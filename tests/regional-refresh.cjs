const {test}=require('node:test'),assert=require('node:assert/strict');
const {createCatalogIndex}=require('../catalog-index.cjs');
const {epicQuote,createEpicCatalog}=require('../epic-catalog.cjs');
const {regionalizePCReferences,mergePCQuotes}=require('../pc-regional-quotes.cjs');
const {createProductPages,renderProduct}=require('../product-pages.cjs');
const {createStoreOffers}=require('../store-offers.cjs');
const {createServer}=require('../server.cjs');
const {chromium,expect}=require('@playwright/test');
const native=(id,price,store='Steam')=>({id,title:'Demo Quest',store,kind:'official',price,regular:999,currency:'MXN',variantType:'base',productType:'game',url:'https://example.com/game',image:'/assets/brand/radarplay.svg'});
test('Las cuatro plataformas publican precios nuevos aunque otra fuente falle, sin conservar productos retirados de la fuente renovada',async()=>{
 for(const platform of ['pc','xbox','ps','switch']){let clock=100000,round=0;const index=createCatalogIndex({file:':memory:',auto:false,spacing:0,refreshMs:1000,now:()=>clock,jobsFor:()=>['official','external'],loadPage:async({job})=>{if(round&&job==='external')throw Object.assign(Error('429'),{retryAfterMs:60000});return {items:job==='official'?[native('base',round?669.33:999),...(!round?[native('retired',100)]:[])]:[native('external',500,'External')],next:null};}});
  try{const query=()=>index.query({platform,region:'MX',currency:'MXN',deals:false});query();await index.step();await index.step();assert.equal(query().total,3);round=1;clock+=2000;query();await index.step();await index.step();const result=query();assert.equal(result.items.find(q=>q.id==='base').price,669.33,platform);assert(!result.items.some(q=>q.id==='retired'));assert(result.items.some(q=>q.id==='external'&&q.refreshPending));assert.equal(result.status.state,'partial');assert(result.status.sources.find(q=>q.name==='official').updatedAt);}
  finally{index.close();}
 }
});
test('Epic exige precio reciente del país correcto y excluye referencias antiguas, cuentas y monedas ajenas',async()=>{
 const clock=Date.parse('2026-12-13T20:00:00Z'),offer={id:'offer1',title:"Marvel’s Spider-Man 2",offerType:'BASE_GAME',productSlug:'marvels-spider-man-2',countriesWhitelist:['MX'],countriesBlacklist:[]},record={country:'MX',price:{currencyCode:'MXN',originalPrice:99900,discountPrice:66933},updatedAt:new Date(clock).toISOString()};
 const q=epicQuote(offer,record,'MX',clock);assert.equal(q.price,669.33);assert.equal(q.discount,33);assert.equal(q.sourcePrice.converted,false);
 for(const changed of [{...record,country:'US'},{...record,price:{...record.price,currencyCode:'USD'}},{...record,updatedAt:'2026-09-18T09:10:31Z'}])assert.equal(epicQuote(offer,changed,'MX',clock),null);
 assert.equal(epicQuote({...offer,countriesBlacklist:['MX']},record,'MX',clock),null);
 let calls=0;const service=createEpicCatalog({now:()=>clock,fetchImpl:async url=>{calls++;if(String(url).includes('store-content'))return Response.json({pages:[{data:{banner:{offerId:'offer1'}}}]});return Response.json(String(url).includes('/price?')?record:offer);}});
 const [a,b]=await Promise.all([service.search('MX',"Marvel's Spider-Man 2"),service.search('MX',"Marvel's Spider-Man 2")]);assert.equal(a.items[0].price,669.33);assert.deepEqual(a,b);assert.equal(calls,3);service.close();
});
test('Los enlaces antiguos usan Steam regional y convierten referencias; Epic sin verificar no recibe un precio estadounidense',async()=>{
 const convert=createStoreOffers({sourceKeys:[],fetchImpl:async()=>Response.json({rates:{USD:1,EUR:1,MXN:20}})}),raw=[{id:'1',gameID:'1',storeID:'1',store:'Steam',title:'Demo Quest',price:39.99,regular:49.99,currency:'USD'},{id:'1',gameID:'1',storeID:'25',store:'Epic Games Store',title:'Demo Quest',price:39.99,regular:49.99,currency:'USD'},{id:'1',gameID:'1',storeID:'3',store:'Other',title:'Demo Quest',price:20,regular:30,currency:'USD'}];
 const result=await regionalizePCReferences(raw,[native('620',612.79)],(items,region)=>convert.convertQuotes(items,region),'Epic Games Store','MX');assert.equal(result.selected.price,null);assert(result.selected.unavailable);assert.equal(result.offers.length,2);assert.equal(result.offers.find(q=>q.store==='Steam').price,612.79);assert.equal(result.offers.find(q=>q.store==='Other').price,400);assert(result.offers.every(q=>q.currency==='MXN'));const ref=result.offers.find(q=>q.store==='Other');assert.equal(mergePCQuotes([...result.offers,{...ref,id:'cheapshark:1:3',gameID:undefined,comparisonSource:'cheapshark'}]).length,result.offers.length);
 const pages=createProductPages({compare:async()=>({offers:[]}),pcSearch:async()=>({items:[native('620',612.79)]}),cheapshark:async()=>({info:{title:'Demo Quest',steamAppID:'620'},deals:[{storeID:'1',price:'39.99',dealID:'steam'},{storeID:'25',price:'39.99',dealID:'epic'}]}),storeNames:async()=>({'1':'Steam','25':'Epic Games Store'}),convertQuotes:(items,region)=>convert.convertQuotes(items,region)});
 const data=await pages.load('/juego/pc/mx/cheapshark-25/1/demo-quest');assert.equal(data.selected.price,null);assert.equal(data.offers[0].price,612.79);const html=renderProduct(data);assert.match(html,/Precio regional pendiente/);assert(!html.includes('39.99'));assert.match(html,/Abrir comparador y guardar meta/);convert.close();
});
test('Un resultado antiguo de PC abre el mismo comparador regional que las fichas modernas',async()=>{
 const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port,browser=await chromium.launch({channel:'chrome',headless:true});
 try{const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin!==origin)return route.abort();if(!u.pathname.startsWith('/api/'))return route.continue();if(u.pathname==='/api/product-detail')return route.fulfill({json:{platform:'pc',region:'MX',selected:native('620',612.79),offers:[native('620',612.79)],editions:[],addOns:[],path:'/juego/pc/mx/steam/620/demo-quest',checkedAt:Date.now()}});if(u.pathname==='/api/stores')return route.fulfill({json:[]});return route.fulfill({json:{items:[],sources:[],days:[],rates:{USD:1,MXN:20}}});});
 await page.goto(origin+'/?plataforma=pc');await page.evaluate(()=>openAnalyticalModal({gameID:'1',storeID:'25',title:'Demo Quest',salePrice:'39.99'}));await expect(page.locator('#consoleComparison')).toBeVisible();await expect(page.locator('#consoleComparisonBody .selected-product')).toContainText('612.79 MXN');await expect(page.locator('#consoleComparisonBody')).not.toContainText('39.99');assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.deepEqual(errors,[]);await page.screenshot({path:'test-results/regional-unified-mobile.png'});
 }finally{await browser.close();await new Promise(r=>server.close(r));}
});
