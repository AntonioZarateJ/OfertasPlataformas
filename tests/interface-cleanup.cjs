const {test}=require('node:test'),assert=require('node:assert/strict');
const {renderNewsPage}=require('../news.cjs');
const {createServer}=require('../server.cjs');
const {chromium,expect}=require('@playwright/test');
test('Las suscripciones muestran una fecha de consulta dinámica sin afirmar validaciones inexistentes ni cargar Auto ads',()=>{
 for(const day of [3,4]){const html=renderNewsPage('/suscripciones',new Date('2026-12-0'+day+'T18:00:00Z'));
  assert(html.includes('Consulta del '+day+' de diciembre de 2026'));assert(!html.includes('Beneficios revisados'));assert(!html.includes('adsbygoogle.js'));assert(!html.includes('data-subscription="android"'));
 }
});
test('Cuatro plataformas, filtros compactos y Navidad opcional funcionan en escritorio y móvil',async()=>{
 const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({channel:'chrome',headless:true});
 try{const page=await browser.newPage({viewport:{width:1366,height:950}}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.clock.setFixedTime(new Date('2026-12-03T18:00:00Z'));
  await page.route('**/api/**',r=>r.fulfill({json:[]}));await page.goto('http://127.0.0.1:'+server.address().port);
  await expect(page.locator('[data-ecosystem]')).toHaveCount(4);await expect(page.locator('#catalogScopeNote,#recentDrops,.catalog-guide')).toHaveCount(0);
  await expect(page.locator('.seasonal-decoration')).toBeVisible();await expect(page.locator('.seasonal-snow span')).toHaveCount(48);
  await expect(page.locator('#catalogFields #pcStoreBar')).toHaveCount(1);await expect(page.locator('.desktop-filter-actions #pcStoreBar')).toHaveCount(0);
  await page.screenshot({path:'test-results/compact-seasonal-desktop.png'});
  for(const width of [390,320]){await page.setViewportSize({width,height:844});await expect(page.locator('#mobileFilterPanel')).toBeVisible();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.locator('#mobileFilterPanel > summary').click();await page.locator('#catalogExplorerFilters>summary').click();await expect(page.locator('#catalogFields #pcStoreSelect')).toBeVisible();await page.locator('#catalogExplorerFilters>summary').click();await page.locator('#closeMobileFilters').click();await page.screenshot({path:'test-results/compact-seasonal-'+width+'.png'});}
  await page.locator('.seasonal-toggle').click();await expect(page.locator('.seasonal-decoration')).toBeHidden();await page.reload();await expect(page.locator('.seasonal-decoration')).toBeHidden();await page.locator('.seasonal-toggle').click();await page.emulateMedia({reducedMotion:'reduce'});await expect(page.locator('.seasonal-snow')).toBeHidden();
  await page.clock.setFixedTime(new Date('2027-02-01T18:00:00Z'));await page.reload();await expect(page.locator('.seasonal-decoration')).toHaveCount(0);assert.deepEqual(errors,[]);
 }finally{await browser.close();await new Promise(r=>server.close(r));}
});
test('La plataforma retirada no inicia consultas a Google Play',async()=>{
 let requests=0;const server=createServer({fetchImpl:async()=>{requests++;throw Error('No debe consultar proveedores');}});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{for(const path of ['/api/console-catalog?platform=android&region=MX','/api/console-comparison?platform=android&region=MX&title=Game&id=example'])assert.equal((await fetch('http://127.0.0.1:'+server.address().port+path)).status,400);assert.equal(requests,0);}finally{await new Promise(r=>server.close(r));}
});
