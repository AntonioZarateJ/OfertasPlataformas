const {test}=require('node:test'),assert=require('node:assert/strict');
const {chromium,expect}=require('@playwright/test');
const merchants=require('../assets/js/merchant-data.js');
const {renderMerchantPage,merchantPaths}=require('../merchant-pages.cjs');
const purchase=require('../assets/js/purchase-details.js');
const {createServer}=require('../server.cjs');
test('Las tiendas reconocen alias exactos, separan cobertura y no atribuyen vendedores desconocidos',()=>{
 assert.equal(merchants.stores.length,22);assert.equal(new Set(merchants.stores.map(s=>s.slug)).size,22);
 for(const alias of ['CDKeys','cd keys','Loaded'])assert.equal(merchants.resolve(alias).slug,'loaded');
 assert.equal(merchants.resolve('Uplay').slug,'ubisoft');assert.equal(merchants.resolve('GreenManGaming').slug,'greenman');
 for(const unknown of ['Steam scam','<img src=x onerror=alert(1)>','https://store.steampowered.com/','steam.evil.test'])assert.equal(merchants.profileLink(unknown),'');
 assert.equal(merchants.resolve('G2A').coverage,'link');assert.equal(merchants.resolve('Humble Store').coverage,'link');assert.equal(merchants.resolve('Eneba').type,'marketplace');
 for(const s of merchants.stores){assert.match(s.url,/^https:\/\//);assert.match(s.source,/^https:\/\//);assert.equal(s.reviewed,'2026-12-07');const html=renderMerchantPage('/tiendas/'+s.slug);assert.match(html,/7 de diciembre de 2026/);assert(!/AggregateRating|ratingValue|★/.test(html));assert(!purchase.factsHTML({store:s.name},'pc','MX').includes('merchant-profile-link'));assert(merchants.brandHTML(s.name).includes(s.name));}
 assert.equal(renderMerchantPage('/tiendas/unknown'),null);assert.equal(renderMerchantPage('/tiendas/%3Cscript%3E'),null);
});
test('Directorio y fichas funcionan sin proveedores, se filtran en móvil y conservan enlaces internos',async()=>{
 let upstream=0;const server=createServer({fetchImpl:async()=>{upstream++;throw Error('No se consulta al proveedor para abrir el directorio');}});await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;let browser;
 try{
 for(const path of merchantPaths){const r=await fetch(origin+path);assert.equal(r.status,200);assert.match(r.headers.get('content-security-policy'),/nonce-/);}
 assert.equal((await fetch(origin+'/tiendas/steam',{method:'HEAD'})).status,200);assert.equal((await fetch(origin+'/tiendas/missing')).status,404);
 const redirect=await fetch(origin+'/tiendas/cdkeys',{redirect:'manual'});assert.equal(redirect.status,301);assert.equal(redirect.headers.get('location'),'/tiendas/loaded');assert.equal((await fetch(origin+'/tiendas/',{redirect:'manual'})).headers.get('location'),'/tiendas');assert.match(await(await fetch(origin+'/sitemap.xml')).text(),/\/tiendas\/loaded/);assert.equal(upstream,0);
 browser=await chromium.launch({headless:true,channel:'chrome'});const page=await browser.newPage({viewport:{width:1366,height:1000},reducedMotion:'reduce'}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
 await page.goto(origin+'/tiendas');await expect(page.locator('[data-merchant-card]:visible')).toHaveCount(22);await page.locator('#merchantSearch').fill('CD Keys');await expect(page.locator('[data-merchant-card]:visible')).toHaveCount(1);await expect(page.locator('[data-merchant-card]:visible h2')).toHaveText('Loaded');await page.getByRole('button',{name:'Restablecer'}).click();await page.locator('#merchantType').selectOption('marketplace');await page.locator('#merchantPlatform').selectOption('switch');await expect(page.locator('[data-merchant-card]:visible')).toHaveCount(3);await page.locator('#merchantCoverage').selectOption('reference');await expect(page.locator('#merchantEmpty')).toBeVisible();await page.getByRole('button',{name:'Restablecer'}).click();
 for(const width of [1366,390,320]){await page.setViewportSize({width,height:900});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:'test-results/merchants-'+width+'.png',fullPage:true});}
 await page.goto(origin+'/tiendas/eneba');await expect(page.getByRole('link',{name:'Visitar tienda'})).toHaveAttribute('target','_blank');await expect(page.getByRole('link',{name:'Ver reseñas en Trustpilot'})).toHaveAttribute('rel',/noopener/);await expect(page.locator('.merchant-breadcrumb a')).not.toHaveAttribute('target','_blank');assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:'test-results/merchant-eneba-mobile.png',fullPage:true});assert.deepEqual(errors,[]);assert.equal(upstream,0);
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});
test('Los accesos del directorio abren la plataforma y la tienda solicitadas en el catálogo',async()=>{
 const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port,browser=await chromium.launch({headless:true,channel:'chrome'});
 try{const page=await browser.newPage(),calls=[],errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin!==origin)return route.abort();if(!u.pathname.startsWith('/api/'))return route.continue();calls.push(u);if(u.pathname==='/api/stores')return route.fulfill({json:[{storeID:'15',storeName:'Fanatical',isActive:1}]});if(u.pathname==='/api/deals')return route.fulfill({json:[{gameID:'demo',dealID:'demo',storeID:'15',title:'Juego en Fanatical',salePrice:'10',normalPrice:'20',savings:'50',thumb:'/assets/brand/radarplay.svg'}]});if(u.pathname==='/api/console-catalog')return route.fulfill({json:{items:[],sources:[],platform:u.searchParams.get('platform'),region:'MX',checkedAt:Date.now()}});return route.fulfill({json:{}});});
 await page.goto(origin+'/tiendas/fanatical');await page.getByRole('link',{name:'Ver ofertas de Fanatical'}).click();await expect(page.locator('#gamesGrid')).toContainText('Juego en Fanatical');assert(calls.some(u=>u.pathname==='/api/deals'&&u.searchParams.get('storeID')==='15'));await expect(page.locator('#gamesGrid .merchant-brand')).toContainText('Fanatical');await expect(page.locator('#gamesGrid .merchant-profile-link')).toHaveCount(0);
 await page.goto(origin+'/tiendas/playstation');await page.getByRole('link',{name:'Explorar PlayStation'}).click();await expect.poll(()=>calls.some(u=>u.pathname==='/api/console-catalog'&&u.searchParams.get('platform')==='ps')).toBe(true);await expect(page.locator('html')).toHaveAttribute('data-platform','ps');assert.deepEqual(errors,[]);
 }finally{await browser.close();await new Promise(r=>server.close(r));}
});
