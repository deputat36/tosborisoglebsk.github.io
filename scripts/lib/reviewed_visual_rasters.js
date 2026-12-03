const {createHash}=require('node:crypto');

function matchesReviewedEdge(png,edge){
 // One reviewed one-pixel edge only; no tolerance on any other pixel.
 if(!edge||edge.scheme!=='rgba-one-column-v1'||!Number.isInteger(edge.x)||!Number.isInteger(edge.y)||!Number.isInteger(edge.height)||edge.height<1||edge.height>100||!/^[a-f0-9]{64}$/.test(edge.masked_sha256||'')||!Array.isArray(edge.colors)||edge.colors.length!==2)throw Error('Invalid reviewed edge registry');
 if(!png||edge.x<0||edge.x>=png.width||edge.y<0||edge.y+edge.height>png.height)return false;
 const counts=new Map();
 for(const entry of edge.colors){
  if(!/^[a-f0-9]{8}$/.test(entry.rgba)||!Number.isInteger(entry.count)||entry.count<1||counts.has(entry.rgba))throw Error('Invalid reviewed edge palette');
  counts.set(entry.rgba,entry.count);
 }
 if([...counts.values()].reduce((a,b)=>a+b,0)!==edge.height)throw Error('Invalid reviewed edge pixel count');
 const copy=Buffer.from(png.data);
 for(let y=edge.y;y<edge.y+edge.height;y++){
  const offset=(y*png.width+edge.x)*4;
  const color=copy.subarray(offset,offset+4).toString('hex');
  if(!counts.get(color))return false;
  counts.set(color,counts.get(color)-1);
  copy.fill(0,offset,offset+4);
 }
 return createHash('sha256').update(copy).digest('hex')===edge.masked_sha256;
}

function applyReviewedRaster(comparison,baseline,png){
 const hashes=baseline.reviewed_raster_sha256;
 if(!Array.isArray(hashes))return comparison;
 if(hashes.length!==2||hashes.some(x=>! /^[a-f0-9]{64}$/.test(x))||!baseline.raster_review_note)throw Error('Invalid reviewed raster registry');
 const identity=['case_id','route','theme','interaction','mode'].every(k=>comparison[k]===baseline[k]);
 if(identity&&comparison.size_equal&&hashes.includes(comparison.current_sha256))return {...comparison,pixel_equivalent:true,equivalence_reason:'reviewed_exact_raster'};
 const edge=baseline.reviewed_raster_edge;
 if(identity&&comparison.size_equal&&edge&&comparison.baseline_sha256===edge.baseline_sha256&&png&&matchesReviewedEdge(png,edge))return {...comparison,pixel_equivalent:true,equivalence_reason:'reviewed_exact_raster_edge'};
 return comparison;
}
module.exports={applyReviewedRaster,matchesReviewedEdge};
