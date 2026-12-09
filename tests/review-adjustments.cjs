const {test}=require('node:test'),assert=require('node:assert/strict');
const {chromium,expect}=require('@playwright/test');
const {createServer}=require('../server.cjs');
const {createReleases}=require('../releases.cjs');
const {enrichSteamArtwork}=require('../steam-artwork.cjs');

test('La agenda devuelve su copia inmediatamente, comparte actualización y recupera la copia guardada; el paquete GTA conserva su precio y arte exacto',async()=>{
 let saved={items:[{title:'Fecha guardada'}],sources:[{status:'ok'}],checkedAt:Date.now()-3*3600000},calls=0,release;
 const gate=new Promise(r=>release=r),snapshots={read:()=>saved,write:(key,data)=>{saved=data;}};
 const fetchImpl=async()=>{calls++;await gate;throw Error('Fuente temporalmente caída');};
 const load=createReleases(fetchImpl,{snapshots,serveStale:true});const first=await load();assert.equal(first.items[0].title,'Fecha guardada');assert(first.refreshing);const count=calls;await load();assert.equal(calls,count);release();await new Promise(r=>setTimeout(r,10));
 const restarted=createReleases(fetchImpl,{snapshots,serveStale:true});assert.equal((await restarted()).items[0].title,'Fecha guardada');load.close();restarted.close();
 const quotes=[{id:'sub:1251933',title:'Grand Theft Auto V Enhanced & Great White Shark Card',price:899,currency:'MXN',image:''}];await enrichSteamArtwork(quotes,'MX',async()=>{throw Error('No necesita otra consulta');});assert.match(quotes[0].image,/1804/);assert.equal(quotes[0].price,899);assert.equal(quotes[0].currency,'MXN');
});

test('El logo limpia las cuatro plataformas, Atrás recupera la ficha y el calendario permite doce meses sin regalos duplicados',async()=>{
 const offer={id:'demo',title:'Juego de prueba',store:'Steam',kind:'official',price:100,regular:200,discount:50,currency:'MXN',url:'https://store.steampowered.com/app/620/',image:'https://example.test/cover.svg',catalogKey:'demo'};
 const index={query:({platform,q})=>({indexed:true,platform,region:'MX',currency:'MXN',items:[{...offer,title:q||'Catálogo inicial'}],total:1,page:1,pages:1,rates:{USD:1,MXN:20},status:{stored:1,complete:true,refreshing:false,sources:[]}}),close(){}};
 const server=createServer({indexService:index,fetchImpl:async()=>Response.json({})});await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port,browser=await chromium.launch({headless:true,channel:'chrome'});
 try{const page=await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce'}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin!==origin)return route.request().resourceType()==='image'?route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="600" height="250"><rect width="600" height="250" fill="teal"/></svg>'}):route.abort();if(!u.pathname.startsWith('/api/')||u.pathname==='/api/catalog-index')return route.continue();return route.fulfill({json:u.pathname==='/api/releases'?{items:[],sources:[],checkedAt:Date.now()}:u.pathname==='/api/coupons'?{items:[],sources:[],region:'MX'}:u.pathname==='/api/stores'?[{storeID:'1',storeName:'Steam'}]:u.pathname==='/api/exchange-rates'?{rates:{USD:1,MXN:20}}:{}});});
 await page.goto(origin);
 for(const platform of ['pc','xbox','ps','switch']){if(platform!=='pc')await page.locator('[data-ecosystem='+platform+']').click();await page.locator('#predictiveSearchInput').fill('Mario Party');await page.locator('#predictiveSearchInput').press('Enter');await expect(page.locator('#catalogHeaderTitle')).toContainText('Mario Party');await page.locator('.radar-brand-link').click();await expect(page.locator('#predictiveSearchInput')).toHaveValue('');await expect(page.locator('#gamesGrid')).toContainText('Catálogo inicial');await expect(page.locator('#catalogHeaderTitle')).not.toContainText('Mario Party');}
 await page.evaluate(async item=>{const q={...item,store:'Eneba',kind:'external'};await openConsoleComparison(q,'switch','MX',{platform:'switch',region:'MX',checkedAt:Date.now(),offers:[q],editions:[],sources:[]});},offer);
 await expect(page.locator('.selected-detail-link')).toBeVisible();await expect(page.locator('#consoleComparison .merchant-profile-link')).toHaveCount(0);assert.equal(await page.locator('.selected-product>img').evaluate(e=>getComputedStyle(e).objectFit),'contain');
 await page.locator('#consoleComparison .coupon-store-link').click();await page.waitForURL('**/cupones?**');await page.goBack();await expect(page.locator('#consoleComparison')).toBeVisible();await expect(page.locator('#consoleComparisonTitle')).toHaveText('Juego de prueba');await page.evaluate(()=>closeConsoleComparison());
 await page.goto(origin+'/calendario');await page.locator('#newsMonthToggle').click();await expect(page.locator('#calendarMonthSelect option')).toHaveCount(12);const last=await page.locator('#calendarMonthSelect option').last().getAttribute('value');await page.locator('#calendarMonthSelect').selectOption(last);await expect(page.locator('#calendarMonthForward')).toBeDisabled();await expect(page.locator('#calendarOverviewTitle')).not.toBeEmpty();assert.equal(await page.locator('#newsGifts').count(),0);
 for(const width of [320,1366]){await page.setViewportSize({width,height:950});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:'test-results/calendar-year-'+width+'.png',fullPage:true});}assert.deepEqual(errors,[]);
 }finally{await browser.close();await new Promise(r=>server.close(r));}
});
