const {test}=require('node:test'),assert=require('node:assert/strict');
const {chromium,expect}=require('@playwright/test');
const {createServer}=require('../server.cjs');
const {renderProduct,createProductPages}=require('../product-pages.cjs');
const {productPagePath}=require('../assets/js/product-links.js');
const purchase=require('../assets/js/purchase-details.js');
const {steamEditions}=require('../steam-editions.cjs');

test('Ordenar conserva monedas separadas y no modifica ni inventa precios, activación o contenido',()=>{
 const rows=[{store:'USD',currency:'USD',price:1},{store:'Gratis',currency:'MXN',price:0},{store:'Caro',currency:'MXN',price:250},{store:'Inválido',currency:'MXN',price:NaN}];
 assert.deepEqual(purchase.ordered(rows,'desc','MXN').map(q=>q.store),['Caro','Gratis','USD']);assert.equal(rows[0].store,'USD');
 assert.match(purchase.factsHTML({title:'Juego',store:'Externa',activation:{regions:['LATAM']}},'pc','MX'),/LATAM/);
 assert.match(purchase.factsHTML({title:'Juego',store:'Externa'},'ps','MX'),/por confirmar/);
 assert.equal(purchase.contentsHTML({title:'Deluxe Edition'}),'');assert(!purchase.contentsHTML({includedItems:['<script>extra</script>']}).includes('<script>'));
});

test('Contenido de paquetes Steam proviene de los enlaces del bloque de compra, sin inferir extras por Deluxe',()=>{
 const html='<div class="game_area_purchase_game_wrapper"><h2>Comprar Juego Deluxe</h2><input name="subid" value="123"><div data-price-final="10000"><a href="https://store.steampowered.com/app/1/">Juego</a><a href="https://store.steampowered.com/app/2/">Expansión</a></div></div>';
 const data={name:'Juego',price_overview:{currency:'MXN',final:5000,initial:10000}};
 const quotes=steamEditions(data,html,'1','MX');assert.deepEqual(quotes[1].includedItems,['Juego','Expansión']);assert.equal(quotes[0].includedItems,undefined);
});

test('Ficha PC mantiene edición exacta al ampliar tiendas y conserva DLC aparte',async()=>{
 const selected={id:'1',title:'Juego Deluxe Edition',store:'Steam',currency:'MXN',price:300,variantType:'edition'};
 const pages=createProductPages({pcSearch:async()=>({items:[selected,{...selected,id:'addon',productType:'addon'}]}),partnerSearch:async()=>({items:[{...selected,id:'partner',store:'Otra tienda',price:250},{...selected,id:'base',title:'Juego',store:'Otra tienda',price:99}]}),observe:async offers=>offers});
 const data=await pages.load(productPagePath(selected,'pc','MX'));assert.deepEqual(data.offers.map(q=>q.id),['1','partner']);assert.equal(data.addOns.length,1);
});

test('Fichas de las cuatro plataformas abren la edición exacta, ordenan sin red y caben en móvil',async()=>{
 const fixtures=new Map();
 for(const platform of ['pc','xbox','ps','switch']){
  const store={pc:'Steam',xbox:'Xbox Store',ps:'PlayStation Store',switch:'Nintendo eShop'}[platform];
  const selected={id:'123',title:'Juego de prueba Deluxe',store,platform,region:'MX',currency:'MXN',price:350,variantType:'edition',kind:'official',edition:platform==='ps'?'PS5':purchase.names[platform],url:'https://example.com/123',image:'/assets/brand/radarplay.svg'};
  const data={selected,platform,region:'MX',path:productPagePath(selected,platform,'MX'),checkedAt:Date.now(),offers:[selected,{...selected,id:'key',store:'Tienda externa',kind:'external',price:200,activation:{service:purchase.names[platform],regions:['LATAM']}}],editions:[selected,{...selected,id:'456',title:'Juego de prueba',variantType:'base',price:150}],addOns:[{...selected,id:'789',title:'Expansión de prueba',productType:'addon',requiresBaseGame:true,price:50}]};fixtures.set(data.path,data);
 }
 const products={load:async path=>fixtures.get(path)||null,render:renderProduct,remember(){},paths:()=>[...fixtures.keys()]};
 const server=createServer({productService:products});await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL||'chrome'});
 try{
  assert.equal((await fetch(origin+'/api/product-detail?path='+encodeURIComponent('https://evil.test'))).status,400);
  assert.equal((await fetch(origin+'/api/product-detail')).status,400);
  assert.equal((await fetch(origin+'/api/product-detail?path='+encodeURIComponent([...fixtures.keys()][0]),{headers:{'Sec-Fetch-Site':'cross-site'}})).status,403);
  const page=await browser.newPage({viewport:{width:1366,height:950}}),errors=[];page.on('pageerror',e=>errors.push(e.message));let calls=0;
  await page.route('**/*',route=>{const url=new URL(route.request().url());if(url.origin!==origin)return route.abort();if(!url.pathname.startsWith('/api/')||url.pathname==='/api/product-detail')return route.continue();calls++;const body=url.pathname==='/api/catalog-index'?{indexed:true,items:[],page:1,total:0,status:{complete:true}}:url.pathname==='/api/console-catalog'?{items:[],sources:[]}:url.pathname==='/api/pc-search'?{items:[]}:[];return route.fulfill({json:body});});
  for(const data of fixtures.values()){
   await page.goto(origin+data.path);await expect(page.locator('h1')).toHaveText(data.selected.title);
   await expect(page.locator('.product-offer').first()).toContainText('200.00');
   await page.locator('#productOfferOrder').selectOption('desc');await expect(page.locator('.product-offer').first()).toContainText('350.00');
   await expect(page.locator('.product-variants article')).toHaveCount(3);await expect(page.locator('.product-variants article').last()).toContainText('DLC / complemento');
   for(const width of [320,390,1366]){await page.setViewportSize({width,height:950});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),data.platform+' '+width);}
   if(data.platform==='ps')await page.screenshot({path:'test-results/purchase-product-desktop.png',fullPage:true});
   await page.getByRole('link',{name:'Abrir comparador y guardar meta'}).click();
   await expect(page.locator('#consoleComparison')).toBeVisible();await expect(page.locator('#consoleComparisonTitle')).toHaveText(data.selected.title);
   await expect(page.locator('.selected-product')).toContainText('350.00');await expect(page.locator('.purchase-offer-list .comparison-row').first()).toContainText('200.00');
   const before=calls;await page.locator('.purchase-offer-tools select').selectOption('desc');await expect(page.locator('.purchase-offer-list .comparison-row').first()).toContainText('350.00');assert.equal(calls,before);
   await expect(page.locator('.edition-detail-link').first()).toHaveAttribute('href',data.path);
   for(const width of [320,390,1366]){await page.setViewportSize({width,height:950});assert(await page.locator('#consoleComparison').evaluate(el=>el.scrollWidth<=el.clientWidth+1),data.platform+' modal '+width);}
   if(data.platform==='ps'){await page.setViewportSize({width:390,height:844});await page.locator('#consoleComparison').screenshot({path:'test-results/purchase-modal-mobile.png'});}
   await page.keyboard.press('Escape');
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close();await new Promise(r=>server.close(r));}
});
