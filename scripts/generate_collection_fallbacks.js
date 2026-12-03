const fs=require('fs'),vm=require('vm'),path=require('path');
const materials=require('../assets/js/materials-core');
const core=require('../assets/js/collection-browser-core');
const newsMedia=require('../assets/js/news-media');
function replaceMount(file,id,content){
 let html=fs.readFileSync(file,'utf8');
 const begin=`<!-- collection:${id}:start -->`,end=`<!-- collection:${id}:end -->`;
 if(html.includes(begin)){html=html.replace(new RegExp(begin+'[\\s\\S]*?'+end),begin+content+end);}
 else{const pattern=new RegExp(`(<div class="container (?:list|grid|tos-summary)" id="${id}">)<div class="empty">[^<]*</div>`);if(!pattern.test(html))throw new Error('Missing fallback mount '+id);html=html.replace(pattern,(_,open)=>open+begin+content+end);}
 fs.writeFileSync(file,html);
}
function main(){
 const materialItems=materials.buildCatalog(JSON.parse(fs.readFileSync('data/materials.json')),JSON.parse(fs.readFileSync('data/articles.json')));
 replaceMount('materials/index.html','articles-list',materialItems.map(materials.render).join(''));
 let html=fs.readFileSync('materials/index.html','utf8').replace('class="container list" id="articles-list"','class="container grid" id="articles-list"');
 const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const available=new Set(materialItems.map(item=>item.topic));
 const options='<option value="">Все темы</option>'+Object.entries(materials.TOPICS).filter(([id])=>available.has(id)).map(([id,label])=>`<option value="${esc(id)}">${esc(label)}</option>`).join('');
 html=html.replace(/<!-- materials:topics:start -->[\s\S]*?<!-- materials:topics:end -->/,'<!-- materials:topics:start -->'+options+'<!-- materials:topics:end -->');
 html=html.replace(/<!-- materials:count:start -->[\s\S]*?<!-- materials:count:end -->/,'<!-- materials:count:start -->Показано: '+materialItems.length+' из '+materialItems.length+'.<!-- materials:count:end -->');
 const metadataFilters='<label for="materials-type"><span id="materials-type-label">Вид материала</span><select class="select" id="materials-type" name="type" aria-labelledby="materials-type-label"><option value="">Все виды</option>'+Object.entries(materials.TYPES).map(([id,label])=>`<option value="${esc(id)}">${esc(label)}</option>`).join('')+'</select></label><label for="materials-region"><span id="materials-region-label">Применимость</span><select class="select" id="materials-region" name="region" aria-labelledby="materials-region-label"><option value="">Все территории</option>'+Object.entries(materials.REGIONS).map(([id,label])=>`<option value="${esc(id)}">${esc(label)}</option>`).join('')+'</select></label>';
 if(html.includes('<!-- materials:metadata:start -->'))html=html.replace(/<!-- materials:metadata:start -->[\s\S]*?<!-- materials:metadata:end -->/,'<!-- materials:metadata:start -->'+metadataFilters+'<!-- materials:metadata:end -->');
 else html=html.replace('<button class="btn" type="button" data-materials-reset>','<!-- materials:metadata:start -->'+metadataFilters+'<!-- materials:metadata:end --><button class="btn" type="button" data-materials-reset>');
 fs.writeFileSync('materials/index.html',html);
 const summary={innerHTML:''};
 const context=vm.createContext({window:{CollectionBrowserCore:core,TosNewsMedia:newsMedia},document:{querySelector:selector=>selector==='#news-summary'?summary:null},URLSearchParams});
 vm.runInContext(fs.readFileSync('assets/js/news.js','utf8'),context);
 const api=vm.runInContext('({newsCard,newsDefaultVisible,renderNewsSummary})',context);
 const news=JSON.parse(fs.readFileSync('data/news.json')).filter(x=>x.status!=='draft').filter(api.newsDefaultVisible).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))||String(b.published_at||'').localeCompare(String(a.published_at||'')));
 const toses=JSON.parse(fs.readFileSync('data/toses.json'));

 // Featured story uses the current verified source record, never a separate summary.
 const featured=news.find(item=>item.id==='mirolyubie-project-winner-2026'&&item.content_origin==='verified');
 if(!featured)throw new Error('Missing published verified featured news');
 const featuredTos=toses.find(tos=>tos.slug===featured.tos_slug);
 if(!featuredTos)throw new Error('Missing featured news TOS');
 const featuredHtml='<section class="section" id="verified-news"><div class="container grid"><article class="card full" data-news-id="'+esc(featured.id)+'"><div class="card-inner"><div class="meta"><span class="tag">Подтверждено источником</span><span class="tag">'+esc(featuredTos.title||featuredTos.name)+'</span>'+(featured.updated_at?'<span class="tag">Обновлено '+esc(featured.updated_at.split('-').reverse().join('.'))+'</span>':'')+'</div><h2>'+esc(featured.title)+'</h2><p>'+esc(featured.lead)+'</p><div class="card-actions"><a class="btn primary" href="/news/'+esc(featured.id)+'/">Читать новость</a><a class="btn" href="/project-check-2026/">Проверка источников</a><a class="btn" href="/tos/'+esc(featuredTos.slug)+'/">Карточка ТОС</a></div></div></article></div></section>';
 const newsPage='news/index.html';
 let newsHtml=fs.readFileSync(newsPage,'utf8');
 const featuredPattern=/<section class="section" id="verified-news">[\s\S]*?<\/section>/g;
 if((newsHtml.match(featuredPattern)||[]).length!==1)throw new Error('Expected exactly one featured news section');
 newsHtml=newsHtml.replace(featuredPattern,()=>featuredHtml);
 newsHtml=newsHtml.replace('победа и сумма публикуются по официальному протоколу. Начало, ход и завершение работ будут указаны только после отдельного подтверждения ТОС.','Победа в конкурсе и запрашиваемая сумма не подтверждают перечисление средств или выполнение работ. Реализация проекта требует отдельного источника.');
 fs.writeFileSync(newsPage,newsHtml);
 const pageSize=24, totalPages=Math.max(1,Math.ceil(news.length/pageSize));
 replaceMount('news/index.html','news-feed',news.slice(0,pageSize).map(x=>api.newsCard(x,toses)).join(''));
 function pagination(page){
  const link=(number,label)=>`<a class="btn" href="${number===1?'/news/':'/news/archive/'+number+'/'}">${label}</a>`;
  return totalPages>1?`${page>1?link(page-1,'← Предыдущая'):''}<span>Страница ${page} из ${totalPages}</span>${page<totalPages?link(page+1,'Следующая →'):''}`:'';
 }
 function pager(html,page){return html.replace(/(<nav[^>]*id="news-pagination"[^>]*>)[\s\S]*?<\/nav>/,(_,open)=>open+pagination(page)+'</nav>');}
 fs.writeFileSync('news/index.html',pager(fs.readFileSync('news/index.html','utf8'),1));
 api.renderNewsSummary(news,news.length);replaceMount('news/index.html','news-summary',summary.innerHTML);
 const newsTemplate=fs.readFileSync('news/index.html','utf8');
 const archiveRoot='news/archive';
 if(fs.existsSync(archiveRoot))for(const name of fs.readdirSync(archiveRoot)){
  const file=path.join(archiveRoot,name,'index.html');
  if(/^\d+$/.test(name)&&Number(name)>totalPages&&fs.existsSync(file)&&fs.readFileSync(file,'utf8').includes('Generated paginated news archive'))fs.rmSync(path.dirname(file),{recursive:true});
 }
 for(let page=2;page<=totalPages;page++){
  const file=path.join(archiveRoot,String(page),'index.html');
  fs.mkdirSync(path.dirname(file),{recursive:true});
  let archive=newsTemplate.replace(/<title>[\s\S]*?<\/title>/,`<title>Архив новостей — страница ${page} | ТОС БГО</title>`)
    .replace(/(<link rel="canonical" href=")[^"]*/,`$1https://tosborisoglebsk.ru/news/archive/${page}/`)
    .replace(/(<meta property="og:url" content=")[^"]*/,`$1https://tosborisoglebsk.ru/news/archive/${page}/`)
    .replace(/(<meta name="description" content=")[^"]*/,`$1Новости, фотографии и полезные материалы территориальных общественных самоуправлений Борисоглебского округа. Архив: страница ${page} из ${totalPages}.`)
    .replace(/<h1>Новости(?: и материалы)?<\/h1>/,`<h1>Архив новостей — страница ${page}</h1>`)
    .replace('<!-- collection:news-feed:start -->'+newsTemplate.split('<!-- collection:news-feed:start -->')[1].split('<!-- collection:news-feed:end -->')[0]+'<!-- collection:news-feed:end -->',
      '<!-- collection:news-feed:start -->'+news.slice((page-1)*pageSize,page*pageSize).map(item=>api.newsCard(item,toses)).join('')+'<!-- collection:news-feed:end -->');
  archive=pager(archive,page).replace('</body>','<!-- Generated paginated news archive --></body>');
  fs.writeFileSync(file,archive);
 }
 // Results use the same renderer in the static and interactive views.
 const doneSummary={innerHTML:''};
 const doneContext=vm.createContext({
   window:{CollectionBrowserCore:core},
   document:{querySelector:selector=>selector==='#done-summary'?doneSummary:null},
   URLSearchParams
 });
 vm.runInContext(fs.readFileSync('assets/js/done.js','utf8'),doneContext);
 const doneApi=vm.runInContext('({donePublished,doneDefaultVisible,doneCard,renderDoneSummary})',doneContext);
 const visibleDone=JSON.parse(fs.readFileSync('data/done.json','utf8')).filter(doneApi.donePublished).filter(doneApi.doneDefaultVisible).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
 replaceMount('done/index.html','done-list',visibleDone.length?visibleDone.map(item=>doneApi.doneCard(item,toses)).join(''):'<div class="empty" data-done-empty-fallback>Содержательных историй пока нет.</div>');
 doneApi.renderDoneSummary(visibleDone,visibleDone.length);
 replaceMount('done/index.html','done-summary',doneSummary.innerHTML);
 // Keep the needs page usable without JavaScript or a working JSON endpoint.
 // Only substantive entries belong to the default needs list; editorial
 // data-collection requests remain discoverable through ?origin=request.
 const needsSummary={innerHTML:''};
 const needsContext=vm.createContext({
   window:{CollectionBrowserCore:core},
   document:{querySelector:selector=>selector==='#needs-summary'?needsSummary:null},
   URLSearchParams
 });
 vm.runInContext(fs.readFileSync('assets/js/needs.js','utf8'),needsContext);
 const needsApi=vm.runInContext('({needsPublished,needsDefaultVisible,needCard,renderNeedsSummary})',needsContext);
 const allNeeds=JSON.parse(fs.readFileSync('data/needs.json','utf8')).filter(needsApi.needsPublished);
 const visibleNeeds=allNeeds.filter(needsApi.needsDefaultVisible).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
 const needsFallback=visibleNeeds.length
   ?visibleNeeds.map(item=>needsApi.needCard(item,toses)).join('')
   :'<div class="empty">Проверенных актуальных потребностей пока нет. Передайте подтверждённую просьбу через страницу контактов.</div>';
 replaceMount('needs/index.html','needs-list',needsFallback);
 needsApi.renderNeedsSummary(visibleNeeds,visibleNeeds.length);
 replaceMount('needs/index.html','needs-summary',needsSummary.innerHTML);
 console.log(`Readable fallback: ${news.length} news, ${materialItems.length} materials, ${visibleDone.length} substantive results, ${visibleNeeds.length} substantive needs (${allNeeds.length-visibleNeeds.length} editorial requests excluded)`);
}
if(require.main===module)main();
module.exports={main};
