const parsers=require('./giftcard-sources.cjs');
const model=require('./assets/js/giftcards-model.js');
const {currencies}=require('./commerce-rules.cjs');
const country={MX:'Mexico',US:'United States',ES:'Spain',GB:'United Kingdom',BR:'Brazil',JP:'Japan'};
const providers=['eneba','k4g','official','instant','kinguin','driffle','yuplay'];
function createGiftcards({fetchImpl,membershipOffers,snapshots=null,now=Date.now,spacing=1200}={}){
 const datasets=new Map(),paused=new Map();let running=false,timer,warm,closed=false,fx,fxTask,lastRegion='';
 const legacy=snapshots?.read('giftcards-v1');for(const region of Object.keys(country)){const stored=snapshots?.read('giftcards-v2|'+region)?.dataset,d=stored||legacy?.datasets?.find(d=>d.region===region);if(d?.region===region&&Array.isArray(d.jobs)){datasets.set(region,d);if(!stored)persist(d);}}
 function persist(d){if(!closed)try{snapshots?.write('giftcards-v2|'+d.region,{dataset:d});}catch{}}
 async function read(url,json=false,options={}){const r=await fetchImpl(url,{...options,signal:AbortSignal.timeout(6500),headers:{Accept:json?'application/json':'text/html',...options.headers}});if(!r.ok)throw Object.assign(Error('Fuente no disponible'),{status:r.status,retryAfter:Math.max(60000,(Number(r.headers.get('retry-after'))||60)*1000)});return json?r.json():r.text();}
 async function exchange(){if(fx&&now()-fx.at<3600000)return fx.rates;if(fxTask)return fxTask;fxTask=read('https://open.er-api.com/v6/latest/USD',true).then(d=>{if(d.rates?.USD!==1)throw Error('Cambio no disponible');fx={rates:d.rates,at:now()};return d.rates;}).finally(()=>fxTask=null);return fxTask;}
 async function load(job,region){const {source,query}=job,stamp=now();
  if(source==='official'){const data=await membershipOffers.get(region);return data.cards.map(q=>({...q,brand:q.platform==='pc'?'steam':'xbox',type:'giftcard',faceCurrency:q.currency,delivery:q.platform==='pc'?'friend':'key',duration:'',units:'',tier:'',region,checkedAt:q.checkedAt,activation:country[region],requirements:q.requirements,kind:'official'}));}
  if((paused.get(source)||0)>now())throw Error('Fuente en pausa');
  if(source==='eneba'){const d=await read('https://ihjzq5lw2r-dsn.algolia.net/1/indexes/*/queries',true,{method:'POST',headers:{'Content-Type':'application/json','x-algolia-api-key':'53864095e814940ffed0f69a897331f1','x-algolia-application-id':'IHJZQ5LW2R'},body:JSON.stringify({requests:[{indexName:'products_'+region.toLowerCase(),query,page:0,hitsPerPage:100}]})});return parsers.eneba(d,region,stamp);}
  if(source==='k4g')return parsers.k4g(await read('https://k4g.com/api/v2/en/store/search?'+new URLSearchParams({query,perPage:'100',hideOutOfStock:'1'}),true),region,stamp);
  if(source==='instant')return parsers.instant(await read('https://www.instant-gaming.com/es/busquedas/?'+new URLSearchParams({query})),region,stamp);
  if(source==='kinguin')return parsers.kinguin(await read('https://www.kinguin.net/listing?'+new URLSearchParams({phrase:query,currency:'EUR'})),region,stamp);
  if(source==='yuplay')return parsers.yuplay(await read('https://www.yuplay.com/products/?'+new URLSearchParams({search:query.replace(' '+country[region],'')})),region,stamp,read);
  return parsers.driffle(await read('https://search.driffle.com/search?'+new URLSearchParams({q:query}),true),region,stamp,read);
 }
 function jobs(region){const c=country[region],queries=['gift card '+c,'Steam '+c,'Xbox '+c,'PlayStation '+c,'Nintendo '+c,'Game Pass '+c,'PlayStation Plus '+c,'Nintendo Switch Online','Robux','V Bucks','Riot '+c,'Netflix '+c,'Spotify '+c,'Apple '+c,'Google Play '+c,'Amazon '+c,'Razer Gold','Discord Nitro','Minecraft Minecoins','EA FC Points'];return queries.flatMap((query,i)=>providers.filter(p=>p!=='official'||i===0).map(source=>({source,query:source==='official'?'':query,at:0,rows:[],status:'new'})));}
 function schedule(){if(closed||running||timer)return;timer=setTimeout(()=>{timer=null;void step();},spacing);timer.unref?.();}
 async function step(){if(closed||running)return;const ds=[...datasets.values()].filter(d=>now()-d.touched<1800000),d=[...ds.slice(ds.findIndex(d=>d.region===lastRegion)+1),...ds.slice(0,ds.findIndex(d=>d.region===lastRegion)+1)].find(d=>d.jobs.some(j=>!j.at||now()-j.at>1800000)),job=d?.jobs.find(j=>!j.at||now()-j.at>1800000);if(!job)return;lastRegion=d.region;running=true;try{const rows=await load(job,d.region);job.rows=rows.slice(0,150);job.status='ok';job.at=now();job.lastGood=now();}catch(e){job.status='unavailable';job.at=now();if([401,403,429].includes(e.status))paused.set(job.source,now()+(e.retryAfter||120000));}finally{running=false;persist(d);schedule();}}
 async function get(region,currency=currencies[region],q=''){
  if(!country[region]||!Object.values(currencies).includes(currency)||typeof q!=='string'||q.length>80)throw Error('Ámbito inválido');
  let d=datasets.get(region);if(!d){d={region,touched:now(),jobs:jobs(region)};datasets.set(region,d);}d.touched=now();const missing=providers.filter(source=>!d.jobs.some(j=>j.source===source));if(missing.length)d.jobs=[...jobs(region).filter(j=>missing.includes(j.source)),...d.jobs];
  if(q.trim()){const query=q.trim()+' '+country[region],urgent=providers.filter(s=>s!=='official').map(source=>d.jobs.find(j=>j.source===source&&j.query===query)||{source,query,at:0,rows:[],status:'new'});d.jobs=[...urgent,...d.jobs.filter(j=>!urgent.includes(j))].slice(0,140);}
  schedule();const rows=new Map();for(const j of d.jobs)for(let row of j.rows||[]){const info=row.kind==='official'?row:parsers.normalize(row,region,row.checkedAt);if(!info)continue;row={...row,...info};if(now()-row.checkedAt<6*3600000&&(!row.priceValidUntil||row.priceValidUntil>now())){const id=row.store+'|'+row.id,old=rows.get(id);if(!old||old.checkedAt<row.checkedAt)rows.set(id,{...row,stale:j.status!=='ok'||now()-row.checkedAt>1800000});}}
  let rates;try{rates=await exchange();}catch{}
  const items=[...rows.values()].flatMap(raw=>{const rate=raw.currency===currency?1:rates?.[currency]/rates?.[raw.currency];if(!Number.isFinite(rate)||rate<=0)return [];const price=Number((raw.price*rate).toFixed(currency==='JPY'?0:2));return [{...raw,price,currency,sourcePrice:{amount:raw.price,currency:raw.currency,converted:currency!==raw.currency},savings:raw.faceValue&&raw.faceCurrency===currency&&raw.type==='giftcard'&&raw.delivery==='key'&&!raw.stale?Number((raw.faceValue-price).toFixed(2)):null}];});
  const states=providers.map(source=>{const js=d.jobs.filter(j=>j.source===source),done=js.filter(j=>j.at).length;return {name:source,done,total:js.length,status:js.some(j=>j.status==='unavailable')?'partial':done===js.length?'ok':'loading',count:items.filter(q=>q.store?.toLowerCase().replace(/[^a-z]/g,'').includes(source.replace('instant','instantgaming'))).length};});
  return {region,currency,items:items.slice(0,2500),sources:states,refreshing:d.jobs.some(j=>!j.at||now()-j.at>1800000),checkedAt:Math.max(0,...items.map(q=>q.checkedAt)),progress:{done:d.jobs.filter(j=>j.at).length,total:d.jobs.length}};
 }
 return {get,step,start(){if(warm)return;void get('MX').catch(()=>{});warm=setInterval(()=>void get('MX').catch(()=>{}),120000);warm.unref?.();},close(){closed=true;clearTimeout(timer);clearInterval(warm);snapshots?.close();}};
}
module.exports={createGiftcards};
