const {createCommerceSnapshots}=require('./commerce-snapshots.cjs');
const {couponSources,parseCouponSource,cappedDiscount}=require('./coupon-source-parser.cjs');
const period=6*3600000;
const dayKey=time=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}).format(time);
function currentCoupon(c,time,region,platform){return Number.isFinite(Date.parse(c.checkedAt))&&Date.parse(c.checkedAt)<=time&&time-Date.parse(c.checkedAt)<=(c.reviewDays||3)*86400000&&(!c.expiresAt||Date.parse(c.expiresAt)>time)&&(!c.expiresOn||dayKey(time)<=c.expiresOn)&&(!c.regions||c.regions.includes(region))&&(platform==='all'||c.platform===platform||c.platforms?.includes(platform));}
function createCouponUpdater({fetchImpl=fetch,snapshots=createCommerceSnapshots(),sources=couponSources,now=Date.now,onSource=()=>{},auto=true}={}){
 const states=new Map();let loaded=false,pending,timer,started=false,closed=false,controller;
 function load(){if(loaded)return;loaded=true;for(const source of sources){const saved=snapshots.read('coupon-source-v1:'+source.id);states.set(source.id,saved&&saved.url===source.url&&(saved.checkedAt===null||Number.isFinite(saved.checkedAt))&&Number.isFinite(saved.nextCheckAt)&&Array.isArray(saved.items)&&saved.items.length<=40&&saved.items.every(c=>typeof c.code==='string'&&typeof c.store==='string'&&Array.isArray(c.productIds)&&Number.isFinite(Date.parse(c.checkedAt)))?{...saved}:{url:source.url,items:[],checkedAt:null,lastAttemptAt:null,nextCheckAt:0,status:'scheduled',failures:0});}}
 function schedule(){if(!started||closed||!auto)return;clearTimeout(timer);load();const next=Math.min(...sources.map(s=>states.get(s.id).nextCheckAt||0));timer=setTimeout(()=>{void refreshDue();},Math.max(1000,Math.min(period,next-now())));timer.unref?.();}
 async function page(source,state,signal){
  let url=new URL(source.url);if(url.protocol!=='https:'||url.username||url.password||url.port)throw Error('source-url');
  const origin=url.origin;
  for(let i=0;i<3;i++){
   const response=await fetchImpl(url.href,{headers:{Accept:'text/html','User-Agent':'RadarPlay/1.0 (+https://salesplataforms.onrender.com; public coupon review)',...(state.etag?{'If-None-Match':state.etag}:{}),...(state.modified?{'If-Modified-Since':state.modified}:{})},redirect:'manual',signal});
   if([301,302,303,307,308].includes(response.status)){await response.body?.cancel();const location=response.headers.get('location');if(!location)throw Error('source-redirect');const next=new URL(location,url);if(next.origin!==origin||next.username||next.password||next.port)throw Error('source-redirect');url=next;continue;}
   if(response.status===304){await response.body?.cancel();if(!state.checkedAt)throw Error('source-unreadable');return {unchanged:true};}
   if(!response.ok){await response.body?.cancel();const retry=response.headers.get('retry-after')||'',delay=/^\d+$/.test(retry)?Number(retry)*1000:Math.max(0,Date.parse(retry)-now())||0;const error=Error([401,403].includes(response.status)?'source-blocked':'source-http');error.delay=Math.max(period,delay,[401,403].includes(response.status)?24*3600000:0);throw error;}
   const type=response.headers.get('content-type')||'';if(type&&!/text\/html|application\/xhtml\+xml/i.test(type)){await response.body?.cancel();throw Error('source-format');}if(!response.body||Number(response.headers.get('content-length'))>2*1024*1024){await response.body?.cancel();throw Error('source-size');}
   const reader=response.body.getReader(),chunks=[];let bytes=0;try{for(;;){const p=await reader.read();if(p.done)break;bytes+=p.value.byteLength;if(bytes>2*1024*1024)throw Error('source-size');chunks.push(Buffer.from(p.value));}}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
   const html=Buffer.concat(chunks).toString('utf8');if(/<title[^>]*>\s*(?:just a moment|access denied|security check)|verify you are human|you(?:'|’)ve been blocked/i.test(html))throw Error('source-blocked');
   return {items:parseCouponSource(html,source,now()),etag:response.headers.get('etag')||'',modified:response.headers.get('last-modified')||''};
  }throw Error('source-redirect');
 }
 async function update(source){
  const previous=states.get(source.id),attempt=now();states.set(source.id,{...previous,status:'updating',lastAttemptAt:attempt});
  try{const result=await page(source,previous,AbortSignal.any([controller.signal,AbortSignal.timeout(9000)]));if(closed)return;const checkedAt=now(),next={...previous,url:source.url,items:result.unchanged?previous.items.map(c=>({...c,checkedAt:new Date(checkedAt).toISOString()})):result.items,checkedAt,lastAttemptAt:attempt,nextCheckAt:checkedAt+period,status:result.unchanged?(previous.items.length?'current':'empty'):result.items.length?'current':'empty',failures:0,etag:result.unchanged?previous.etag:result.etag,modified:result.unchanged?previous.modified:result.modified,reason:null};snapshots.write('coupon-source-v1:'+source.id,next);states.set(source.id,next);
  }catch(error){if(closed)return;const next={...previous,lastAttemptAt:attempt,nextCheckAt:now()+Math.max(period,error.delay||0),status:'unavailable',failures:(previous.failures||0)+1,reason:['source-blocked','source-unreadable','source-format','source-size','source-redirect'].includes(error.message)?error.message:'source-unavailable'};states.set(source.id,next);try{snapshots.write('coupon-source-v1:'+source.id,next);}catch{}}
  const state=states.get(source.id);try{onSource({name:source.name,status:state.status,count:state.items.length,checkedAt:state.checkedAt});}catch{}
 }
 function refreshDue(){
  if(closed)return Promise.resolve();if(pending)return pending;load();const due=sources.filter(s=>(states.get(s.id).nextCheckAt||0)<=now());if(!due.length){schedule();return Promise.resolve();}controller=new AbortController();clearTimeout(timer);
  pending=(async()=>{let cursor=0;async function worker(){while(cursor<due.length&&!closed){await update(due[cursor++]);if(cursor<due.length&&!closed)await new Promise(r=>setTimeout(r,250));}}await Promise.all([worker(),worker()]);})().finally(()=>{pending=null;controller=null;schedule();});return pending;
 }
 function get(region='MX',platform='all'){
  load();const time=now(),items=[],statuses=[];for(const source of sources){const state=states.get(source.id),base=state.checkedAt?state.items:source.seeds||[];const previous=state.status==='unavailable'||state.status==='updating'&&Boolean(state.checkedAt);const rows=base.filter(c=>currentCoupon(c,time,region,platform)).map(c=>({...c,...(c.automatic?{upTo:Boolean(c.upTo&&cappedDiscount(c.sourceDetails||c.title,c.percent))}:{}),...(previous?{previous:true}:{}),sourceId:source.id}));items.push(...rows);statuses.push({id:source.id,name:source.name,store:source.store,source:source.url,status:state.status,count:rows.length,checkedAt:state.checkedAt,lastAttemptAt:state.lastAttemptAt,nextCheckAt:state.nextCheckAt||null,reason:state.reason||null});}
  return {items:items.slice(0,300),sources:statuses,refresh:{intervalHours:6,totalSources:statuses.length,availableSources:statuses.filter(s=>['current','empty'].includes(s.status)).length,updating:Boolean(pending),lastSuccessAt:Math.max(0,...statuses.map(s=>s.checkedAt||0))||null,nextCheckAt:Math.min(...statuses.map(s=>s.nextCheckAt||time)),automatic:true}};
 }
 return {get,refreshDue,start(){if(started||closed)return;started=true;load();schedule();},async close(){closed=true;clearTimeout(timer);controller?.abort();await pending;snapshots.close();}};
}
module.exports={createCouponUpdater,currentCoupon,period};
