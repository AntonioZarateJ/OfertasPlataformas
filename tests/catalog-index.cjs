const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {randomUUID}=require('node:crypto');
const {createCatalogIndex}=require('../catalog-index.cjs');
const {createIndexProviders}=require('../catalog-index-providers.cjs');
const {createServer}=require('../server.cjs');
const native=(n,extra={})=>({id:String(n),title:'Juego '+n,store:'Oficial',kind:'official',price:n,regular:n*2,discount:50,currency:'MXN',productType:'game',url:'https://example.test/game/'+n,...extra});
test('Índice persistente: 3000 ofertas, descuento global del producto 2999, páginas y filtros sin nuevas consultas',async()=>{
 const file=path.join(__dirname,'../test-results/catalog-'+randomUUID()+'.sqlite');let calls=0;
 const loadPage=async({cursor})=>{calls++;const start=Number(cursor||0);return {items:Array.from({length:60},(_,i)=>native(start+i+1,{discount:start+i+1===2999?99:50})),next:start+60<3000?start+60:null};};
 let index=createCatalogIndex({file,loadPage,jobsFor:()=>['official'],spacing:0,auto:false});
 try{
  for(let i=0;i<100;i++)index.query({platform:'ps',region:'MX',currency:'MXN'});assert.equal(calls,0);
  for(let i=0;i<50;i++)await index.step();assert.equal(calls,50);
  let result=index.query({platform:'ps',region:'MX',currency:'MXN',sort:'discountDesc'});assert.equal(result.total,3000);assert.equal(result.pages,30);assert.equal(result.items[0].id,'2999');assert(result.status.complete);
  result=index.query({platform:'ps',region:'MX',currency:'MXN',sort:'priceDesc',page:30});assert.equal(result.items.length,100);assert.equal(result.items.at(-1).price,1);
  result=index.query({platform:'ps',region:'MX',currency:'MXN',min:2999,max:3000});assert.equal(result.total,2);assert.equal(calls,50);
  index.close();index=createCatalogIndex({file,loadPage,jobsFor:()=>['official'],spacing:0,auto:false});result=index.query({platform:'ps',region:'MX',currency:'MXN',sort:'discountDesc'});assert.equal(result.items[0].id,'2999');assert.equal(calls,50);
  const other=index.query({platform:'xbox',region:'MX',currency:'MXN'});assert.equal(other.total,0);assert(!other.status.complete);
 }finally{index.close();for(const suffix of ['', '-wal','-shm'])fs.rmSync(file+suffix,{force:true});}
});
test('Actualización conserva la versión completa, reanuda el cursor tras 429 y sustituye ofertas retiradas',async()=>{
 let clock=100000,fail=false,round=0,calls=0;const cursors=[];
 const index=createCatalogIndex({file:':memory:',now:()=>clock,refreshMs:1000,spacing:0,auto:false,jobsFor:()=>['official'],loadPage:async({cursor})=>{calls++;cursors.push(cursor);if(fail){const error=Error('429');error.retryAfterMs=60000;throw error;}return {items:[native(round+Number(cursor||0))],next:cursor===null?1:null};}});
 try{
  index.query({platform:'xbox',region:'MX',currency:'MXN'});await index.step();await index.step();assert.equal(index.query({platform:'xbox',region:'MX',currency:'MXN'}).total,2);
  clock+=2000;round=100;index.query({platform:'xbox',region:'MX',currency:'MXN'});await index.step();fail=true;await index.step();const previous=index.query({platform:'xbox',region:'MX',currency:'MXN'});assert(previous.status.complete);assert(previous.status.refreshing);assert(previous.items.some(q=>Number(q.id)>=100));assert(previous.items.some(q=>Number(q.id)<100));const count=calls;await index.step();assert.equal(calls,count);
  fail=false;clock+=61000;await index.step();const refreshed=index.query({platform:'xbox',region:'MX',currency:'MXN'});assert(!refreshed.status.refreshing);assert(refreshed.items.every(q=>Number(q.id)>=100));assert.equal(cursors.at(-1),1);
 }finally{index.close();}
});
test('Filtros del índice respetan divisa, fuente, edición y región; SQL y parámetros inválidos no se interpolan',async()=>{
 const index=createCatalogIndex({file:':memory:',spacing:0,auto:false,jobsFor:()=>['official'],loadPage:async()=>({items:[native(1,{price:10,currency:'USD',genres:['Action']}),native(2,{price:120,kind:'external',productType:'addon',requiresBaseGame:true}),native(3,{price:90,rating:4.5,ratingCount:100,variantType:'edition'})],next:null})});
 try{
  index.query({platform:'switch',region:'MX'});await index.step();index.saveRates({USD:1,MXN:20});
  const query=extra=>index.query({platform:'switch',region:'MX',currency:'MXN',...extra});
  assert.equal(query({sort:'priceDesc'}).items[0].id,'1');assert.equal(query({type:'addon',source:'external'}).total,1);assert.equal(query({rating:90}).items[0].id,'3');assert.equal(query({genre:'action'}).total,1);assert.equal(query({q:"' OR 1=1 --"}).total,0);assert.throws(()=>query({min:NaN}));assert.throws(()=>query({sort:'price; DROP TABLE catalog_offers'}));assert.equal(query({}).total,3);
 }finally{index.close();}
});
test('El proveedor PC usa final real, respeta Retry-After y no publica respuestas de respaldo como sincronizadas',async()=>{
 let response=Response.json(Array.from({length:60},(_,i)=>({gameID:String(i+1)})),{headers:{'X-Total-Page-Count':'1'}});
 const provider=createIndexProviders({cheapsharkFetch:async()=>response,consoleCatalog:async()=>({items:[],sources:[{status:'unavailable'}]}),steamCatalog:async()=>{throw Error('No debe usar Steam');}});
 const input={platform:'pc',region:'MX',job:'cheapshark',deals:true,cursor:null,signal:new AbortController().signal};assert.equal((await provider(input)).next,null);
 response=Response.json({}, {status:429,headers:{'Retry-After':'3600'}});await assert.rejects(provider(input),e=>e.retryAfterMs===3600000);
 response=Response.json([], {headers:{'X-RadarPlay-Snapshot-At':'123'}});await assert.rejects(provider(input));
 await assert.rejects(provider({...input,platform:'ps',job:'official'}));
});
test('API de catálogo consulta la base y valida filtros antes de exponer datos o iniciar ámbitos arbitrarios',async()=>{
 const index=createCatalogIndex({file:':memory:',auto:false,spacing:0,jobsFor:()=>['official'],loadPage:async()=>({items:[native(2999,{discount:99})],next:null})});
 index.query({platform:'ps',region:'MX',currency:'MXN'});await index.step();
 const server=createServer({indexService:index,fetchImpl:async()=>Response.json({rates:{USD:1,MXN:20}})});await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 try{const r=await fetch(origin+'/api/catalog-index?platform=ps&region=MX&currency=MXN&sort=discountDesc');assert.equal(r.status,200);assert.equal((await r.json()).items[0].id,'2999');
 for(const q of ['platform=android','platform=ps&page=-1','platform=ps&min=NaN','platform=ps&sort=unknown','platform=ps&url=https://example.com'])assert.equal((await fetch(origin+'/api/catalog-index?'+q)).status,400,q);
 assert.equal((await fetch(origin+'/.data/catalog.sqlite')).status,404);
 }finally{await new Promise(r=>server.close(r));}
});
test('Una fuente nueva se incorpora a la sincronización en curso y un límite de cobertura no congela renovaciones futuras',async()=>{
 let names=['official'],clock=100000;const index=createCatalogIndex({file:':memory:',auto:false,spacing:0,refreshMs:1000,now:()=>clock,jobsFor:()=>names,loadPage:async({job,cursor})=>({items:[native(job==='epic'?2:1,{store:job==='epic'?'Epic Games Store':'Steam',discount:33})],next:job==='official'&&cursor===null?1:null,limited:job==='epic'})});
 try{const query=()=>index.query({platform:'pc',region:'MX',currency:'MXN',deals:false});query();await index.step();names=['official','epic'];assert(query().status.sources.some(s=>s.name==='epic'));await index.step();await index.step();let d=query();assert(!d.status.refreshing);assert.equal(d.status.state,'partial');assert(!d.status.complete);assert.equal(query().items.find(q=>q.store==='Epic Games Store').store,'Epic Games Store');assert.equal(index.query({platform:'pc',region:'MX',currency:'MXN',deals:false,store:'25'}).total,1);clock+=2000;d=query();assert(d.status.refreshing);}
 finally{index.close();}
});
