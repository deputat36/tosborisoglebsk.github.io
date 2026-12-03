const assert=require('node:assert/strict'),{applyReviewedRaster}=require('./lib/reviewed_visual_rasters');
const baseline={case_id:'case',route:'/workbench/',theme:'light',interaction:'none',mode:'screen',reviewed_raster_sha256:['a'.repeat(64),'b'.repeat(64)],raster_review_note:'Two visually reviewed identical layouts'};
const sample={...baseline,size_equal:true,current_sha256:'a'.repeat(64),pixel_equivalent:false};
assert.equal(applyReviewedRaster(sample,baseline).pixel_equivalent,true);
for(const change of [{current_sha256:'c'.repeat(64)},{route:'/news/'},{size_equal:false},{theme:'dark'}])assert.equal(applyReviewedRaster({...sample,...change},baseline).pixel_equivalent,false);
assert.throws(()=>applyReviewedRaster(sample,{...baseline,reviewed_raster_sha256:['a']}));
console.log('Reviewed raster hashes accept only exact known bytes and matching case identity');

const {createHash}=require('node:crypto');
const png={width:3,height:4,data:Buffer.alloc(3*4*4,255)};
const offset=(y)=>((y*3+1)*4);
const color=Buffer.from('f5e5beff','hex');color.copy(png.data,offset(1));
const masked=Buffer.from(png.data);for(let y=0;y<4;y++)masked.fill(0,offset(y),offset(y)+4);
const edge={scheme:'rgba-one-column-v1',baseline_sha256:'d'.repeat(64),x:1,y:0,height:4,masked_sha256:createHash('sha256').update(masked).digest('hex'),colors:[{rgba:'ffffffff',count:3},{rgba:'f5e5beff',count:1}]};
const edgeBaseline={...baseline,reviewed_raster_edge:edge};
const edgeSample={...sample,current_sha256:'c'.repeat(64),baseline_sha256:edge.baseline_sha256};
assert.equal(applyReviewedRaster(edgeSample,edgeBaseline,png).equivalence_reason,'reviewed_exact_raster_edge');
const shifted={...png,data:Buffer.from(png.data)};shifted.data.fill(255,offset(1),offset(1)+4);color.copy(shifted.data,offset(2));
assert.equal(applyReviewedRaster(edgeSample,edgeBaseline,shifted).pixel_equivalent,true);
for(const index of [0,offset(2)]){const changed={...png,data:Buffer.from(png.data)};changed.data[index]=1;assert.equal(applyReviewedRaster(edgeSample,edgeBaseline,changed).pixel_equivalent,false);}
assert.equal(applyReviewedRaster({...edgeSample,route:'/news/'},edgeBaseline,png).pixel_equivalent,false);
assert.equal(applyReviewedRaster({...edgeSample,baseline_sha256:'e'.repeat(64)},edgeBaseline,png).pixel_equivalent,false);
assert.throws(()=>applyReviewedRaster(edgeSample,{...edgeBaseline,reviewed_raster_edge:{...edge,height:101}},png));
console.log('Reviewed one-column edge requires exact pixels elsewhere, exact palette/count and case identity');
