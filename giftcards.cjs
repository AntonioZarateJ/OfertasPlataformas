const {mexicoCards,loadMexicoCard}=require('./giftcard-mexico-store.cjs');
const {loadOfficialMinecoins}=require('./official-minecoins.cjs');
const parsers=require('./giftcard-sources.cjs');
const model=require('./assets/js/giftcards-model.js');
const {currencies}=require('./commerce-rules.cjs');
const country={MX:'Mexico',US:'United States',ES:'Spain',GB:'United Kingdom',BR:'Brazil',JP:'Japan'};
const vendors=['eneba','k4g','instant','kinguin','driffle','yuplay'];
const providers=[...vendors,'official','buygiftcards'];
const regularRefresh=30*60_000, discoveryRefresh=3*60*60_000;
const due=(job,time)=>job.priority||!job.at||time-job.at>(job.discovery?discoveryRefresh:regularRefresh);
const jobKey=job=>job.source+'|'+model.key(job.query);
const newJob=(source,query,discovery=false)=>({source,query,discovery,at:0,rows:[],status:'new'});
function createGiftcards({fetchImpl,membershipOffers,snapshots=null,now=Date.now,spacing=1200}={}){
 const datasets=new Map(),paused=new Map(),views=new WeakMap();let running=false,timer,warm,closed=false,fx,fxTask,lastRegion='';
 const legacy=snapshots?.read('giftcards-v1');for(const region of Object.keys(country)){const stored=snapshots?.read('giftcards-v2|'+region)?.dataset,d=stored||legacy?.datasets?.find(d=>d.region===region);if(d?.region===region&&Array.isArray(d.jobs)){datasets.set(region,d);if(!stored)persist(d);}}
 function persist(d){if(!closed)try{snapshots?.write('giftcards-v2|'+d.region,{dataset:d});}catch{}}
 async function read(url,json=false,options={}){const r=await fetchImpl(url,{...options,signal:AbortSignal.timeout(6500),headers:{Accept:json?'application/json':'text/html',...options.headers}});if(!r.ok)throw Object.assign(Error('Fuente no disponible'),{status:r.status,retryAfter:Math.max(60000,(Number(r.headers.get('retry-after'))||60)*1000)});return json?r.json():r.text();}
 async function exchange(){if(fx&&now()-fx.at<3600000)return fx.rates;if(fxTask)return fxTask;fxTask=read('https://open.er-api.com/v6/latest/USD',true).then(d=>{if(d.rates?.USD!==1)throw Error('Cambio no disponible');fx={rates:d.rates,at:now()};return d.rates;}).finally(()=>fxTask=null);return fxTask;}
 async function load(job,region){const {source,query}=job,stamp=now();
  if(source==='official'&&query==='minecoins')return loadOfficialMinecoins(read,region,stamp);
  if(source==='official'){const data=await membershipOffers.get(region);return data.cards.map(q=>({...q,department:'gaming',brand:q.platform==='pc'?'steam':'xbox',type:'giftcard',faceCurrency:q.currency,delivery:q.platform==='pc'?'friend':'key',duration:'',units:'',tier:'',region,checkedAt:q.checkedAt,activation:country[region],requirements:q.requirements,kind:'official'}));}
  if((paused.get(source)||0)>now())throw Error('Fuente en pausa');
  if(source==='buygiftcards')return loadMexicoCard(read,query,stamp);
  if(source==='eneba'){const d=await read('https://ihjzq5lw2r-dsn.algolia.net/1/indexes/*/queries',true,{method:'POST',headers:{'Content-Type':'application/json','x-algolia-api-key':'53864095e814940ffed0f69a897331f1','x-algolia-application-id':'IHJZQ5LW2R'},body:JSON.stringify({requests:[{indexName:'products_'+region.toLowerCase(),query,page:0,hitsPerPage:100}]})});return parsers.eneba(d,region,stamp);}
  if(source==='k4g')return parsers.k4g(await read('https://k4g.com/api/v2/en/store/search?'+new URLSearchParams({query,perPage:'100',hideOutOfStock:'1'}),true),region,stamp);
  if(source==='instant')return parsers.instant(await read('https://www.instant-gaming.com/es/busquedas/?'+new URLSearchParams({query})),region,stamp);
  if(source==='kinguin')return parsers.kinguin(await read('https://www.kinguin.net/listing?'+new URLSearchParams({phrase:query,currency:'EUR'})),region,stamp);
  if(source==='yuplay')return parsers.yuplay(await read('https://www.yuplay.com/products/?'+new URLSearchParams({search:query.replace(' '+country[region],'')})),region,stamp,read);
  return parsers.driffle(await read('https://search.driffle.com/search?'+new URLSearchParams({q:/minecoin/i.test(query)?query+' Global':query}),true),region,stamp,read);
 }
 function jobs(region){
  const jobs=[newJob('official','minecoins'),...vendors.map(source=>newJob(source,'minecoins')),newJob('official','')];
  jobs.push(...vendors.map(source=>newJob(source,'gift card '+country[region])));
  const brands=Object.keys(model.brands);
  const preferred=['steam','amazon','playstation','xbox','nintendo','gamepass','roblox','uber','google','netflix','liverpool','coppel'];
  const ordered=[...new Set([...preferred,...brands])];
  for(const brand of ordered){
   if(region==='MX'&&Object.hasOwn(mexicoCards,brand))jobs.push(newJob('buygiftcards',brand,true));
   const query=regionQuery(model.searchQueries(brand)[0],region);
   for(const source of vendors)jobs.push(newJob(source,query,true));
  }
  return [...new Map(jobs.map(job=>[jobKey(job),job])).values()];
 }
 function regionQuery(query,region){
  return /minecoins?|robux|v[ -]?bucks|game pass|switch online|plus|nitro|razer|points/i.test(query)?query:query+' '+country[region];
 }
 function prioritize(dataset,requested){
  const known=new Map(dataset.jobs.map(job=>[jobKey(job),job]));
  const urgent=requested.map(job=>{
   const existing=known.get(jobKey(job));
   if(existing&&now()-existing.at>regularRefresh)existing.priority=true;
   return existing||job;
  });
  const keys=new Set(urgent.map(jobKey));
  const remaining=dataset.jobs.filter(job=>!keys.has(jobKey(job)));
  const next=[...urgent,...remaining];
  // Keep scheduled discovery slots even when visitors request many different searches.
  let custom=0;
  dataset.jobs=next.filter(job=>job.scheduled||custom++<72);
 }
 function schedule(){if(closed||running||timer)return;timer=setTimeout(()=>{timer=null;void step();},spacing);timer.unref?.();}
 async function step(){if(closed||running)return;const ds=[...datasets.values()].filter(d=>now()-d.touched<1800000),d=[...ds.slice(ds.findIndex(d=>d.region===lastRegion)+1),...ds.slice(0,ds.findIndex(d=>d.region===lastRegion)+1)].find(d=>d.jobs.some(j=>due(j,now()))),job=d?.jobs.find(j=>due(j,now()));if(!job)return;lastRegion=d.region;running=true;try{const rows=await load(job,d.region);job.rows=rows.slice(0,150);job.status='ok';job.at=now();job.lastGood=now();}catch(e){job.status='unavailable';job.at=now();if([401,403,429].includes(e.status))paused.set(job.source,now()+(e.retryAfter||120000));}finally{job.priority=false;running=false;views.delete(d);persist(d);schedule();}}
 async function get(region,currency=currencies[region],q='',{brand,type,preview=false}={}){
  if(!country[region]||!Object.values(currencies).includes(currency)||typeof q!=='string'||q.length>80)throw Error('Ámbito inválido');
  let d=datasets.get(region);
  if(!d){d={region,touched:now(),jobs:[]};datasets.set(region,d);}
  d.touched=now();
  if(d.planVersion!==4){
   const existing=new Map(d.jobs.map(job=>[jobKey(job),job]));
   const required=jobs(region).map(job=>({...job,...existing.get(jobKey(job)),discovery:job.discovery,scheduled:true}));
   const scheduled=new Set(required.map(jobKey));
   d.jobs=[...required,...d.jobs.filter(job=>!scheduled.has(jobKey(job))).slice(0,72)];
   d.planVersion=4;
   persist(d);
  }
  if(!preview){
   const queries=brand?model.searchQueries(brand,type):q.trim()?[q.trim()]:[];
   const requested=queries.flatMap((query,index)=>vendors.map(source=>newJob(source,index===0?regionQuery(query,region):query)));
   if(region==='MX'&&Object.hasOwn(mexicoCards,brand))requested.unshift(newJob('buygiftcards',brand,true));
   if(requested.length)prioritize(d,requested);
  }
  schedule();
  const cached=views.get(d);
  let rows=cached?.until>now()?cached.rows:null;
  if(!rows){
   rows=new Map();for(const j of d.jobs)for(let row of j.rows||[]){const info=row.kind==='official'?row:parsers.normalize(row,region,row.checkedAt);if(!info)continue;row={...row,...info};if(now()-row.checkedAt<6*3600000&&(!row.priceValidUntil||row.priceValidUntil>now())){const id=row.store+'|'+row.id,old=rows.get(id);if(!old||old.checkedAt<row.checkedAt)rows.set(id,{...row,stale:j.status!=='ok'||now()-row.checkedAt>(j.discovery?discoveryRefresh:regularRefresh)});}}
   views.set(d,{rows,until:now()+5000});
  }
  let rates;
  if(preview){rates=fx&&now()-fx.at<3600000?fx.rates:null;if(!rates)void exchange().catch(()=>{});}
  else try{rates=await exchange();}catch{}
  const items=[...rows.values()].flatMap(raw=>{const rate=raw.currency===currency?1:rates?.[currency]/rates?.[raw.currency];if(!Number.isFinite(rate)||rate<=0)return [];const price=Number((raw.price*rate).toFixed(currency==='JPY'?0:2));return [{...raw,price,currency,sourcePrice:{amount:raw.price,currency:raw.currency,converted:currency!==raw.currency},savings:raw.faceValue&&raw.faceCurrency===currency&&raw.type==='giftcard'&&raw.delivery==='key'&&!raw.payment&&!raw.stale?Number((raw.faceValue-price).toFixed(2)):null}];});
  if(preview){
   const ranked=[...items].filter(q=>!q.stale&&!q.payment&&/^https:\/\//.test(q.image||'')).sort((a,b)=>a.price-b.price);
   const picks=[];
   for(const department of ['gaming','marketplaces','entertainment','food','fashion','technology','grocery','travel','home','mobile','financial']){
    const item=ranked.find(q=>q.department===department);
    if(item)picks.push(item);
   }
   for(const item of ranked){if(picks.length>=3)break;if(!picks.some(q=>q.brand===item.brand))picks.push(item);}
   return {region,currency,items:picks.slice(0,3).map(item=>{
    const {brand,type,department,image,price,faceValue,faceCurrency,units,duration,tier}=item;
    return {brand,name:model.brands[brand][0],type,department,image,price,faceValue,faceCurrency,units,duration,tier,product:model.groupKey(item)};
   })};
  }
  const states=providers.filter(source=>source!=='buygiftcards'||region==='MX').map(source=>{const js=d.jobs.filter(j=>j.source===source),done=js.filter(j=>j.at).length;return {name:source,done,total:js.length,status:js.some(j=>j.status==='unavailable')?'partial':done===js.length?'ok':'loading',count:items.filter(q=>q.store?.toLowerCase().replace(/[^a-z]/g,'').includes(source.replace('instant','instantgaming'))).length};});
  return {region,currency,items:items.slice(0,2500),sources:states,refreshing:d.jobs.some(j=>due(j,now())),checkedAt:Math.max(0,...items.map(q=>q.checkedAt)),progress:{done:d.jobs.filter(j=>j.at).length,total:d.jobs.length}};
 }
 return {get,step,start(){if(warm)return;void get('MX').catch(()=>{});warm=setInterval(()=>void get('MX').catch(()=>{}),120000);warm.unref?.();},close(){closed=true;clearTimeout(timer);clearInterval(warm);snapshots?.close();}};
}
module.exports={createGiftcards};
