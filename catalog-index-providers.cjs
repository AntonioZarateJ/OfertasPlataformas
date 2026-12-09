function createIndexProviders({cheapsharkFetch,consoleCatalog,steamCatalog}){
 return async function loadPage({platform,region,deals,job,cursor,signal,q=''}){
  if(job==='cheapshark'){
   const page=Number(cursor||0),url=new URL('https://www.cheapshark.com/api/1.0/deals');url.search=new URLSearchParams({pageSize:'60',pageNumber:String(page),sortBy:'Savings',...(deals?{onSale:'1'}:{})});
   if(q)url.searchParams.set('title',q);
   const response=await cheapsharkFetch(url.href,{signal:AbortSignal.any([signal,AbortSignal.timeout(12000)])});
   if(!response.ok){const error=Error('Comparador en pausa');error.retryAfterMs=(Number(response.headers.get('Retry-After'))||60)*1000;throw error;}
   if(response.headers.has('X-RadarPlay-Snapshot-At')){const error=Error('El proveedor está entregando una consulta anterior');error.retryAfterMs=60000;throw error;}
   const items=await response.json();if(!Array.isArray(items))throw Error('Catálogo inválido');
   const total=Number(response.headers.get('X-Total-Page-Count'));
   return {items,next:items.length<60||total>0&&page+1>=total?null:page+1};
  }
  const source=job==='official'?'official':'external',options={source,onlyDeals:deals,sort:'relevance',cursor:cursor||{},details:false,includeAddOns:true,signal};
  const result=platform==='pc'?await steamCatalog(region,q,options):await consoleCatalog(platform,region,q,options);
  if(result.sources?.some(s=>s.status==='unavailable')){const error=Error('Fuente no disponible');error.retryAfterMs=Math.max(60,...result.sources.map(s=>Number(s.retryAfter)||0))*1000;throw error;}
  return {items:result.items,next:result.next,limited:Boolean(result.partial)||/limita la búsqueda/i.test(result.scope||'')};
 };
}
module.exports={createIndexProviders};
