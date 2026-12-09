const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {DatabaseSync}=require('node:sqlite');
const {chromium,expect}=require('@playwright/test');
const {createCatalogIndex}=require('../catalog-index.cjs');
const {createIndexProviders}=require('../catalog-index-providers.cjs');
const {createServer}=require('../server.cjs');
const offer=(id,title,price=100)=>({id:String(id),title,store:'Steam',kind:'official',price,regular:price*2,discount:50,currency:'MXN',productType:'game',url:'https://example.test/'+id});

test('Una búsqueda consulta su título antes que el catálogo general, comparte SQLite, pagina y filtra sin repetir proveedores',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-search-')),file=path.join(dir,'catalog.sqlite'),calls=[];
 const options={file,auto:false,spacing:0,jobsFor:()=>['official'],loadPage:async args=>{calls.push(args);return {items:args.q?Array.from({length:120},(_,i)=>offer(Number(args.cursor||0)*120+i,args.q+' '+i,i+1)):[],next:args.cursor===null?1:null};}};
 let index=createCatalogIndex(options);
 try{index.startSet('switch','MX',true);for(let i=0;i<20;i++)index.query({platform:'switch',region:'MX',deals:false,q:'Mario Party'});
 await index.step();assert.equal(calls[0].q,'mario party');let result=index.query({platform:'switch',region:'MX',deals:false,q:'MARIO PARTY',currency:'MXN'});assert.equal(result.total,120);assert.equal(result.items.length,100);assert.equal(result.status.complete,false);
 for(let i=0;i<10&&!result.status.complete;i++){await index.step();result=index.query({platform:'switch',region:'MX',deals:false,q:'Mario Party',currency:'MXN'});}assert.equal(result.total,240);assert(result.status.complete);
 const count=calls.length;assert.equal(index.query({platform:'switch',region:'MX',deals:false,q:'Mario Party',currency:'MXN',page:3}).items.length,40);assert.equal(index.query({platform:'switch',region:'MX',deals:false,q:'Mario Party',currency:'MXN',max:1}).total,2);assert.equal(calls.length,count);
 index.close();const db=new DatabaseSync(file);db.exec('ALTER TABLE catalog_sets DROP COLUMN search');db.close();
 index=createCatalogIndex(options);assert.equal(index.query({platform:'switch',region:'MX',deals:false,q:'Mario Party',currency:'MXN'}).total,240);assert.equal(calls.length,count);
 for(let i=0;i<75;i++)index.query({platform:'ps',region:'MX',q:'Consulta '+i});
 const read=new DatabaseSync(file,{readOnly:true});assert(read.prepare("SELECT COUNT(*) AS n FROM catalog_sets WHERE search<>''").get().n<=64);read.close();
 }finally{index.close();fs.rmSync(dir,{recursive:true,force:true});}
});

test('Los proveedores reciben el título en las cuatro plataformas y las sugerencias se aprovechan sin completar un catálogo global',async()=>{
 const seen=[];const provider=createIndexProviders({cheapsharkFetch:async url=>{seen.push(new URL(url).searchParams.get('title'));return Response.json([]);},steamCatalog:async(r,q)=>{seen.push(q);return {items:[],sources:[]};},consoleCatalog:async(p,r,q)=>{seen.push(q);return {items:[],sources:[]};}});
 for(const [platform,job]of [['pc','cheapshark'],['pc','steam'],['xbox','official'],['ps','official'],['switch','official']])await provider({platform,job,region:'MX',deals:false,q:'Mario Party',signal:new AbortController().signal});assert.deepEqual(seen,Array(5).fill('Mario Party'));
 const index=createCatalogIndex({file:':memory:',auto:false,spacing:0,jobsFor:()=>['official'],loadPage:async()=>({items:[offer(2,'Mario Party actual')],next:null})});
 try{index.seedSearch({platform:'switch',region:'MX',q:'Mario Party',items:[offer(1,'Mario Party anterior'),offer(9,'Otro juego')]});let result=index.query({platform:'switch',region:'MX',deals:false,q:'Mario Party'});assert.equal(result.total,1);assert.equal(result.status.complete,false);await index.step();result=index.query({platform:'switch',region:'MX',deals:false,q:'Mario Party'});assert.deepEqual(result.items.map(i=>i.id),['2']);assert.equal(result.status.complete,true);
 }finally{index.close();}
 const limited=createCatalogIndex({file:':memory:',auto:false,spacing:0,maxOffers:1,jobsFor:()=>['official'],loadPage:async()=>({items:[offer(1,'Mario Party'),offer(2,'Mario Party Deluxe')],next:null})});
 try{limited.query({platform:'switch',region:'MX',q:'Mario Party'});await limited.step();const result=limited.query({platform:'switch',region:'MX',q:'Mario Party'});assert.equal(result.status.complete,false);assert.equal(result.status.state,'partial');}finally{limited.close();}
});

test('Buscar en PC y consolas limpia resultados anteriores, muestra carga y entrega la primera página sin esperar el final en móvil y PC',async()=>{
 const index=createCatalogIndex({file:':memory:',auto:false,spacing:0,jobsFor:()=>['official'],loadPage:async({q,cursor})=>({items:q?[offer(1,q+' Deluxe',20)]:[offer(99,'Catálogo anterior')],next:q&&cursor===null?1:null})});
 const server=createServer({indexService:index,fetchImpl:async()=>Response.json({rates:{USD:1,MXN:20}})});await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port,browser=await chromium.launch({channel:'chrome',headless:true});
 try{const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin!==origin)return route.abort();if(!u.pathname.startsWith('/api/')||u.pathname==='/api/catalog-index')return route.continue();return route.fulfill({json:u.pathname==='/api/exchange-rates'?{rates:{USD:1,MXN:20}}:u.pathname==='/api/stores'?[{storeID:'1',storeName:'Steam'}]:{}});});
 await page.goto(origin+'/?plataforma=pc');
 for(const [i,platform]of ['pc','xbox','ps','switch'].entries()){
 if(i)await page.locator('[data-ecosystem='+platform+']').click();await page.setViewportSize({width:i%2?1366:390,height:900});
 await page.locator('#predictiveSearchInput').fill('Mario Party');await page.locator('#predictiveSearchInput').press('Enter');
 await expect(page.locator('#loadingState')).toBeVisible();await expect(page.locator('#loadingText')).toContainText('Mario Party');await expect(page.locator('#catalogLocalEmpty')).toBeHidden();assert.equal(await page.locator('#gamesGrid').textContent(),'');
 await index.step();await expect(page.locator('#gamesGrid>.steam-card')).toHaveCount(1);await expect(page.locator('#loadingState')).toBeHidden();await expect(page.locator('#catalogPageNote')).toContainText('Seguimos consultando');await expect(page.locator('#catalogLocalEmpty')).toBeHidden();
 for(let n=0;n<12&&!index.query({platform,region:'MX',deals:false,q:'Mario Party'}).status.complete;n++)await index.step();await expect(page.locator('#catalogPageNote')).toContainText('coincidencias guardadas');assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 }
 await page.screenshot({path:'test-results/targeted-search-desktop.png'});await page.setViewportSize({width:390,height:844});await page.screenshot({path:'test-results/targeted-search-mobile.png'});
 let pausedCalls=0;await page.clock.install();await page.route('**/api/catalog-index?**',route=>{if(new URL(route.request().url()).searchParams.get('q')!=='pausa')return route.fallback();pausedCalls++;return route.fulfill({status:429,headers:{'Retry-After':'7'},json:{error:'En pausa',retryAfter:7}});});
 await page.locator('#predictiveSearchInput').fill('pausa');await page.locator('#predictiveSearchInput').press('Enter');await expect(page.locator('#catalogPageStatus')).toContainText('Reintentaremos');await expect(page.locator('#catalogLocalEmpty')).toBeHidden();assert.equal(pausedCalls,1);await page.clock.fastForward(6000);assert.equal(pausedCalls,1);await page.clock.fastForward(2000);await expect.poll(()=>pausedCalls).toBe(2);assert.deepEqual(errors,[]);
 }finally{await browser.close();await new Promise(r=>server.close(r));}
});
