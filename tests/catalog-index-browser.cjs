const {test}=require('node:test'),assert=require('node:assert/strict');
const {chromium,expect}=require('@playwright/test');
const {createCatalogIndex}=require('../catalog-index.cjs');
const {createServer}=require('../server.cjs');
test('La web ordena 3000 ofertas guardadas en cada plataforma, salta a la página 30 y filtra sin consultas a tiendas',async()=>{
 let providerCalls=0;
 const index=createCatalogIndex({file:':memory:',auto:false,spacing:0,jobsFor:()=>['official'],loadPage:async({platform,cursor})=>{
  providerCalls++;const start=Number(cursor||0);return {items:Array.from({length:60},(_,i)=>{const n=start+i+1,discount=n===2999?99:50;return platform==='pc'&&n!==1?{gameID:String(n),title:'Juego '+n,storeID:'7',salePrice:String(n),normalPrice:String(n*100),savings:String(discount),variantType:'base',dealID:'d'+n,steamRatingPercent:'90',thumb:'https://example.test/cover.jpg'}:{id:String(n),title:'Juego '+n,store:platform==='pc'?'Steam':'Tienda oficial',kind:'official',productType:'game',price:n,regular:n*100,discount,currency:'MXN',rating:4.5,ratingCount:100,variantType:'base',url:'https://store.steampowered.com/app/620/',image:'https://example.test/cover.jpg'};}),next:start+60<3000?start+60:null};
 }});
 for(const platform of ['pc','xbox','ps','switch'])index.startSet(platform,'MX',true);
 for(let i=0;i<200;i++)await index.step();index.saveRates({USD:1,MXN:20});assert.equal(providerCalls,200);
 const server=createServer({indexService:index,fetchImpl:async()=>Response.json({rates:{USD:1,MXN:20}})});await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port,browser=await chromium.launch({channel:'chrome',headless:true});
 try{const page=await browser.newPage({viewport:{width:1366,height:1000},reducedMotion:'reduce'}),errors=[];let oldCatalogCalls=0;page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==origin)return r.abort();if(!u.pathname.startsWith('/api/')||u.pathname==='/api/catalog-index')return r.continue();if(['/api/deals','/api/console-catalog'].includes(u.pathname))oldCatalogCalls++;return r.fulfill({json:u.pathname==='/api/exchange-rates'?{rates:{USD:1,MXN:20}}:u.pathname==='/api/stores'?[{storeID:'7',storeName:'GOG'}]:{}});});
 await page.goto(origin+'/?plataforma=pc');const cards=page.locator('#gamesGrid>.steam-card');
 for(const platform of ['pc','xbox','ps','switch']){
  if(platform!=='pc')await page.locator('[data-ecosystem='+platform+']').click();
  await expect(cards).toHaveCount(100);await expect(page.locator('#catalogHeaderTitle')).toContainText({pc:'PC',xbox:'Xbox',ps:'PlayStation',switch:'Nintendo Switch'}[platform]);await expect(cards.first()).toContainText('Juego 2999');await expect(page.locator('#catalogPageStatus')).toContainText('3000');await expect(page.locator('#catalogPageLast')).toBeEnabled();
  await page.locator('#catalogPageLast').click();await expect(page.locator('#catalogPageNumbers [aria-current=page]')).toHaveText('30');await expect(cards).toHaveCount(100);
  if(!await page.locator('#catalogKind').isVisible())await page.locator('#catalogExplorerFilters>summary').click();
  await page.locator(platform==='pc'?'#sortSelect':'#consoleOrder').selectOption(platform==='pc'?'PriceDesc':'priceDesc');await expect(cards.first()).toContainText('Juego 3000');await expect(page.locator('#catalogPageNumbers [aria-current=page]')).toHaveText('1');
  await page.locator('#catalogPriceMax').fill('100');await expect(cards).toHaveCount(platform==='pc'?5:100);await expect(page.locator('#catalogPageStatus')).toContainText(platform==='pc'?'de 5 ofertas':'de 100 ofertas');
  await page.locator('#catalogPanelReset').click();await expect(cards).toHaveCount(100);assert.equal(providerCalls,200);assert.equal(oldCatalogCalls,0);
 }
 await page.locator('#catalogExplorerFilters>summary').click();await page.locator('#catalogExplorer').scrollIntoViewIfNeeded();await page.screenshot({path:'test-results/indexed-filters-desktop.png'});
 for(const width of [320,390,768]){await page.setViewportSize({width,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+width);if(width===390)await page.screenshot({path:'test-results/indexed-filters-mobile.png'});}
 assert.deepEqual(errors,[]);
 }finally{await browser.close();await new Promise(r=>server.close(r));}
});
