const {createEditorialCalendars}=require('./editorial-calendars.cjs');
const {randomBytes}=require('node:crypto');
const {vandalReleases}=require('./editorial-releases.cjs');
const dayMs=86400000;
const clean=s=>String(s||'').replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&#39;|&#039;/g,"'").replace(/&quot;/g,'"').trim();
function steamReleases(html){
 const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
 return [...String(html).matchAll(/<a\b[^>]*data-ds-appid="(\d+)"[^>]*>([\s\S]*?)<\/a>/g)].flatMap(([,id,row])=>{
  const text=clean(row.match(/class="[^"]*search_released[^"]*"[^>]*>([\s\S]*?)<\/div>/)?.[1]);
  const d=text.match(/^(\d{1,2}) ([A-Z][a-z]{2}), (\d{4})$/);if(!d||!months.includes(d[2]))return [];
  return [{title:clean(row.match(/class="title"[^>]*>([^<]*)/)?.[1]),start:`${d[3]}-${String(months.indexOf(d[2])+1).padStart(2,'0')}-${d[1].padStart(2,'0')}`,image:row.match(/<img[^>]*src="([^"]+)"/)?.[1],url:`https://store.steampowered.com/app/${id}/`,platforms:['pc'],kind:'release',source:'Steam'}];
 });
}
function nintendoReleases(hits){return hits.filter(p=>!p.releaseDateDisplay&&['TITLE','DLC'].includes(p.eshopDetails?.productType)).map(p=>({title:p.title,start:p.releaseDate?.slice(0,10),hardware:p.platform,image:p.productImage?`https://assets.nintendo.com/image/upload/c_fit,w_640,h_360,q_auto,f_auto/${p.productImage}`:p.productImageSquare,url:new URL(p.url,'https://www.nintendo.com').href,platforms:['switch'],kind:p.dlcType||p.eshopDetails.productType==='DLC'?'dlc':'release',source:'Nintendo México'}));}
function xboxReleases(products){return Object.values(products||{}).filter(p=>p.availableOn?.some(x=>/Xbox/i.test(x))).map(p=>({title:p.title,start:p.releaseDate?.slice(0,10),image:(p.images?.superHeroArt?.url||p.images?.boxArt?.url)+'?w=460&h=215&q=75',url:`https://www.xbox.com/es-MX/games/store/_/${p.productId}`,platforms:['xbox'],kind:'release',source:'Xbox México'}));}
function playstationRelease(html,id){
 const state=Object.create(null);
 for(const match of html.matchAll(/<script id="env:[^"]*"[^>]*>([\s\S]*?)<\/script>/g)){try{for(const [key,value] of Object.entries(JSON.parse(match[1]).cache||{}))state[key]={...state[key],...value};}catch{}}
 const product=state['Product:'+id];if(!product?.releaseDate||!product.name)return null;
 const media=(product.media||[]).map(m=>m.__ref?state[m.__ref]:m).filter(Boolean);
 const image=media.find(m=>m.type==='IMAGE'&&m.role==='FOUR_BY_THREE_BANNER')||media.find(m=>m.type==='IMAGE'&&m.role==='MASTER')||media.find(m=>m.type==='IMAGE');
 return {title:product.name,start:product.releaseDate.slice(0,10),image:image?.url?image.url+'?w=460':undefined,url:'https://store.playstation.com/es-mx/product/'+id,platforms:['ps'],hardware:product.platforms?.join(' / '),kind:'release',source:'PlayStation Store México'};
}
function createReleases(fetchImpl,{now=Date.now,snapshots=null,serveStale=false}={}){
 const current=snapshots?.read('calendar-releases-v4'),stored=current||snapshots?.read('calendar-releases-v3')||snapshots?.read('calendar-releases-v2');
 let snapshot=stored&&Array.isArray(stored.items)&&Number.isFinite(stored.checkedAt)&&stored.checkedAt<=now()&&now()-stored.checkedAt<7*dayMs?stored:null,expires=current&&snapshot?snapshot.checkedAt+2*3600000:0,pending,timer;
 const otherEditorial=createEditorialCalendars(fetchImpl,{now,snapshots});
 let loadDeadline;
 let editorial=snapshots?.read('calendar-editorial-v1');
 async function editorialReleases(start,end){
  if(editorial&&Array.isArray(editorial.items)&&editorial.checkedAt<=now()&&now()-editorial.checkedAt<(editorial.partial?6:24)*3600000){const rows=editorial.items.slice();rows.partial=editorial.partial;return rows;}
  const years=[...new Set([new Date(start).getUTCFullYear(),new Date(end).getUTCFullYear()])],paths=years.map(year=>'/13/'+year),base=new Date(start),items=[],failures=[];
  for(let i=6;i<12;i++){const date=new Date(Date.UTC(base.getUTCFullYear(),base.getUTCMonth()+i,1));paths.push('/'+(date.getUTCMonth()+1)+'/'+date.getUTCFullYear());}
  const queue=[...new Set(paths)];await Promise.all(Array.from({length:2},async()=>{while(queue.length){const path=queue.shift();try{const response=await fetchImpl('https://vandal.elespanol.com/lanzamientos/0/videojuegos'+path,{signal:AbortSignal.any([AbortSignal.timeout(5000),loadDeadline])});if(!response.ok)throw Error('Calendario editorial no disponible');const charset=/charset=([^;\s]+)/i.exec(response.headers.get('content-type')||'')?.[1]||'windows-1252',html=new TextDecoder(charset).decode(await response.arrayBuffer()),parsed=vandalReleases(html);if(!parsed.length&&!/No tenemos registrados lanzamientos/i.test(html))throw Error('Formato editorial no reconocido');items.push(...parsed.map(p=>({...p,sourceCheckedAt:now()})));}catch{failures.push(path);}}}));
  if(!items.length)throw Error('Calendario editorial no disponible');
  const rows=[...new Map(items.map(p=>[[p.url,p.start||p.releaseWindow,p.platforms.join(',')].join('|'),p])).values()];rows.partial=failures.length>0;editorial={items:rows,checkedAt:now(),partial:rows.partial};try{snapshots?.write('calendar-editorial-v1',editorial);}catch{}return rows;
 }
 async function json(url,body,headers={}){const r=await fetchImpl(url,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...headers},body:body?JSON.stringify(body):undefined,signal:AbortSignal.any([AbortSignal.timeout(8000),loadDeadline])});if(!r.ok)throw Error('HTTP '+r.status);return r.json();}
 async function load(){
  loadDeadline=AbortSignal.timeout(11000);
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}).format(now()),start=Date.parse(today),end=start+365*dayMs;
  const tasks=[['Steam',async()=>{let rows=[];for(let page=0;page<3;page++){const u=new URL('https://store.steampowered.com/search/results/');u.search=new URLSearchParams({start:String(page*100),count:'100',filter:'comingsoon',category1:'998',infinite:'1',cc:'mx',l:'english',ignore_preferences:'1'});const data=await json(u);if(typeof data.results_html!=='string')throw Error('Formato Steam');rows.push(...steamReleases(data.results_html));if((page+1)*100>=data.total_count)break;}return rows;}],
   ['Xbox',async()=>{let rows=[],cursor;for(let page=0;page<4;page++){const filters={PlayWith:{id:'PlayWith',choices:[{id:'XboxOne'},{id:'XboxSeriesX|S'}]},orderby:{id:'orderby',choices:[{id:'ReleaseDate desc'}]}};const data=await json('https://emerald.xboxservices.com/xboxcomfd/browse?locale=es-MX',{Filters:Buffer.from(JSON.stringify(filters)).toString('base64'),ReturnFilters:false,ChannelId:'',ChannelKeyToBeUsedInResponse:'page',EncodedCT:cursor},{'x-ms-api-version':'1.1','MS-CV':randomBytes(16).toString('base64')+'.0'});if(!data.productSummaries)throw Error('Formato Xbox');const items=xboxReleases(data.productSummaries);rows.push(...items);cursor=data.channels?.page?.encodedCT;if(!cursor||items.some(p=>p.start&&p.start<today))break;}return rows;}],
   ['PlayStation',async()=>{
    const url=new URL('https://web.np.playstation.com/api/graphql/v1//op');url.searchParams.set('operationName','categoryGridRetrieve');url.searchParams.set('variables',JSON.stringify({id:'3bf499d7-7acf-4931-97dd-2667494ee2c9',pageArgs:{size:100,offset:0},sortBy:{name:'conceptReleaseDate',isAscending:true},filterBy:[],facetOptions:[],maxResults:null}));url.searchParams.set('extensions',JSON.stringify({persistedQuery:{version:1,sha256Hash:'88c0b9a1273c6d320c51cd73e390924e21ae28bf09f01cde8b84b1034b16cd03'}}));
    const data=await json(url,null,{'x-psn-store-locale-override':'es-MX'});const products=data.data?.categoryGridRetrieve?.products;if(!Array.isArray(products))throw Error('Formato PlayStation');

    const selected=products.filter(p=>/^[A-Z0-9_-]{10,80}$/.test(p.id)&&!/(?:deluxe|premium|collector|ultimate|digital artbook)/i.test(p.name)).slice(0,24);const rows=[];let failures=0;
    for(let i=0;i<selected.length&&!loadDeadline.aborted;i+=3){const group=await Promise.allSettled(selected.slice(i,i+3).map(async p=>{const r=await fetchImpl('https://store.playstation.com/es-mx/product/'+p.id,{signal:AbortSignal.any([AbortSignal.timeout(4000),loadDeadline])});if(!r.ok)throw Error('Ficha PlayStation');return playstationRelease(await r.text(),p.id);}));for(const result of group){if(result.status==='fulfilled'&&result.value)rows.push(result.value);else failures++;}}
    if(selected.length&&!rows.length)throw Error('Fechas PlayStation');rows.partial=failures>0||loadDeadline.aborted;return rows;
   }],
   ['Nintendo',async()=>{const data=await json('https://u3b6gr4ua3-dsn.algolia.net/1/indexes/*/queries',{requests:[{indexName:'store_game_es_mx_release_des',params:new URLSearchParams({hitsPerPage:'200',filters:'availability:"Próximos lanzamientos"',attributesToRetrieve:'title,releaseDate,releaseDateDisplay,dlcType,eshopDetails.productType,productImage,productImageSquare,url,platform'}).toString()}]},{'x-algolia-api-key':'a29c6927638bfd8cee23993e51e721c9','x-algolia-application-id':'U3B6GR4UA3'});if(!Array.isArray(data.results?.[0]?.hits))throw Error('Formato Nintendo');return nintendoReleases(data.results[0].hits);}],
   ['Vandal',()=>editorialReleases(start,end)],
   ...['gameinformer','pcgamer'].map(source=>[source==='gameinformer'?'Game Informer':'PC Gamer',async()=>{const results=await Promise.allSettled([...new Set([new Date(start).getUTCFullYear(),new Date(end).getUTCFullYear()])].map(year=>otherEditorial(source,year,loadDeadline)));const rows=results.flatMap(r=>r.status==='fulfilled'?r.value:[]);if(!rows.length)throw Error('Sin fechas editoriales');rows.partial=results.some(r=>r.status==='rejected'||r.value.partial);return rows;}])];
  const results=await Promise.allSettled(tasks.map(([,load])=>load()));const sources=results.map((r,i)=>({name:tasks[i][0],status:r.status==='fulfilled'?(r.value.partial?'partial':'ok'):'unavailable'}));
  const published=results.flatMap((r,i)=>r.status==='fulfilled'?r.value.map(p=>({...p,sourceCheckedAt:p.sourceCheckedAt||now()})):tasks[i][0]==='Vandal'?[...(snapshot?.items||[]),...(snapshot?.windows||[])].filter(p=>p.sourceType==='editorial'&&Number.isFinite(p.sourceCheckedAt)&&now()-p.sourceCheckedAt<7*dayMs).map(p=>({...p,stale:true})):[]);
  const items=published.filter(p=>p.title&&/^\d{4}-\d{2}-\d{2}$/.test(p.start||'')&&Date.parse(p.start)>=start&&Date.parse(p.start)<=end);
  const unique=[...new Map(items.map(p=>[p.platforms[0]+'|'+p.url+'|'+p.start,p])).values()].sort((a,b)=>a.start.localeCompare(b.start)).slice(0,1800);
  if(!unique.length&&snapshot)return {...snapshot,stale:true,sources};
  const windows=published.filter(p=>p.releaseWindow&&['month','year'].includes(p.precision)&&p.releaseWindow.slice(0,4)>=today.slice(0,4)&&p.releaseWindow.slice(0,4)<=String(new Date(end).getUTCFullYear())).slice(0,250);
  return {items:unique,windows,sources,checkedAt:now(),through:new Date(end).toISOString().slice(0,10),scope:'Fechas exactas de tiendas y medios especializados, con fuente. Cobertura parcial; las fechas pueden cambiar.'};
 }
 function refresh(){if(!pending)pending=load().then(data=>{snapshot=data;expires=now()+(data.sources.some(s=>s.status!=='ok')?300000:7200000);try{snapshots?.write('calendar-releases-v4',data);}catch{}return data;}).finally(()=>pending=null);return pending;}
 const get=async()=>{if(snapshot&&expires>now())return snapshot;const work=refresh();if(!serveStale)return work;void work.catch(()=>{});return snapshot?{...snapshot,stale:true,refreshing:true}:{items:[],sources:[],checkedAt:null,loading:true,refreshing:true};};
 get.start=()=>{if(timer)return;void get();timer=setInterval(()=>void get(),300000);timer.unref?.();};get.close=()=>{clearInterval(timer);timer=null;if(pending)void pending.finally(()=>snapshots?.close?.()).catch(()=>{});else snapshots?.close?.();};return get;
}
module.exports={createReleases,steamReleases,nintendoReleases,xboxReleases,playstationRelease};
