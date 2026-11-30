const {test}=require('node:test'),assert=require('node:assert/strict');
const {steamSearchItems}=require('../steam-catalog.cjs');
const {createServer}=require('../server.cjs');
const {chromium,expect}=require('@playwright/test');
const row=(id='1091500',price=29970,regular='Mex$ 999.00',final='Mex$ 299.70')=>`<a href="https://store.steampowered.com/app/${id}/" data-ds-appid="${id}"><img src="https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${id}/header.jpg"><span class="title">Cyberpunk &amp; Co</span><div data-price-final="${price}"><div class="discount_original_price">${regular}</div><div class="discount_final_price">${final}</div></div></a>`;
test('Steam directo conserva moneda, importe y juego; descarta precios de otra región',()=>{
 const items=steamSearchItems(row(),'MX');assert.equal(items.length,1);assert.equal(items[0].price,299.7);assert.equal(items[0].currency,'MXN');assert.equal(items[0].regular,999);
 assert.equal(steamSearchItems(row('1',999,'$ 19.99','$ 9.99'),'MX').length,0);
 assert.equal(steamSearchItems(row('1',999,'19,99€','9,99€'),'ES')[0].regular,19.99);
 assert.equal(steamSearchItems(row()+row(),'MX').length,1);
});
test('El servidor consulta Steam una vez para catálogos idénticos sin tocar CheapShark',async()=>{
 let calls=0;const server=createServer({fetchImpl:async url=>{calls++;assert.equal(new URL(url).hostname,'store.steampowered.com');return Response.json({results_html:row(),total_count:100});}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{const url='http://127.0.0.1:'+server.address().port+'/api/console-catalog?platform=pc&region=MX&source=official';
 const results=await Promise.all(Array.from({length:4},()=>fetch(url).then(r=>r.json())));assert.equal(calls,1);assert(results.every(r=>r.items[0].price===299.7));assert.equal(results[0].next.official.offset,60);
 }finally{await new Promise(r=>server.close(r));}
});
test('Un 429 de una hora activa Steam; búsqueda, metas y reconexión no esperan esa hora',async()=>{
 const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];let restored=false,deals=0;page.on('pageerror',e=>errors.push(e.message));
  const item=steamSearchItems(row(),'MX')[0];
  await page.route('**/api/**',async route=>{
   const u=new URL(route.request().url());let data={},status=200,headers={};
   if(u.pathname==='/api/deals'){deals++;if(!restored){status=429;headers={'Retry-After':'3600','X-RadarPlay-Limit':'provider'};data={source:'provider',retryAfter:3600};}else data=[{gameID:'old',title:'Comparador recuperado',storeID:'1',salePrice:10,normalPrice:20,savings:50}];}
   if(u.pathname==='/api/stores')data=[];
   if(u.pathname==='/api/console-catalog')data={platform:u.searchParams.get('platform'),region:'MX',items:[item],sources:[{name:'Steam',status:'ok',url:item.url}],checkedAt:Date.now(),scope:'Steam directo',next:null};
   if(u.pathname==='/api/console-comparison')data={platform:'pc',region:'MX',checkedAt:Date.now(),offers:[item],editions:[item],otherEditions:[],addOns:[],sources:[{name:'Steam',status:'ok'}],searchLinks:[],coverage:'Steam regional'};
   await route.fulfill({status,headers,json:data});
  });
  await page.goto('http://127.0.0.1:'+server.address().port);
  await expect(page.locator('#gamesGrid')).toContainText('Cyberpunk & Co');await expect(page.locator('#pcDirectNotice')).toContainText('no incluye Epic');assert.equal(deals,1);
  await page.locator('.console-card-heart').click();await page.reload();await expect(page.locator('.console-card-heart')).toHaveAttribute('aria-pressed','true');
  await page.locator('.console-compare').click();await expect(page.locator('.selected-product')).toContainText('$299.70 MXN');
  await page.locator('#consoleTarget').fill('200');await page.getByRole('button',{name:'Guardar meta',exact:true}).click();await expect(page.locator('#consoleAlertFeedback')).toContainText('200');await page.keyboard.press('Escape');
  await page.locator('#predictiveSearchInput').fill('Cyberpunk');
  await expect(page.locator('.suggestion-row').first()).toContainText('299.70');
  await page.locator('#predictiveSearchInput').fill('');
  restored=true;await page.getByRole('button',{name:'Comprobar si volvió el comparador'}).click();await expect(page.locator('#gamesGrid')).toContainText('Comparador recuperado');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.deepEqual(errors,[]);
 }finally{await browser.close();await new Promise(r=>server.close(r));}
});
