const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createReleases,steamReleases,nintendoReleases,playstationRelease}=require('../releases.cjs');
const {createServer}=require('../server.cjs');
const {renderNewsPage}=require('../news.cjs');
const {chromium,expect}=require('@playwright/test');
const steam='<a data-ds-appid="123"><img src="https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/123/header.jpg"><span class="title">Próximo juego</span><div class="search_released responsive_secondrow">3 Dec, 2026</div></a>';
test('PlayStation conserva la fecha de la ficha elegida al combinar fragmentos de la página',()=>{
 const id='UP0000-TEST',html='<script id="env:one">'+JSON.stringify({cache:{['Product:'+id]:{name:'Juego elegido',releaseDate:'2026-12-03T06:00:00Z',media:[{__ref:'Media:cover'}]},'Media:cover':{type:'IMAGE',role:'MASTER',url:'https://image.api.playstation.com/cover.jpg'}}})+'</script><script id="env:two">'+JSON.stringify({cache:{['Product:'+id]:{platforms:['PS5']},'Product:OTHER':{releaseDate:'2027-01-01',name:'Otra edición'}}})+'</script>';
 const release=playstationRelease(html,id);assert.equal(release.start,'2026-12-03');assert.equal(release.title,'Juego elegido');assert.equal(release.hardware,'PS5');assert.match(release.image,/cover.jpg/);assert.equal(playstationRelease(html,'MISSING'),null);
});
test('La agenda descarta fechas aproximadas, comparte consultas y conserva el último resultado si falla una tienda',async()=>{
 assert.equal(steamReleases(steam.replace('3 Dec, 2026','December 2026')).length,0);
 assert.equal(steamReleases(steam)[0].start,'2026-12-03');
 assert.equal(nintendoReleases([{title:'Sin fecha',releaseDate:'2026-12-31',releaseDateDisplay:'2026',eshopDetails:{productType:'TITLE'}}]).length,0);
 let calls=0,clock=Date.parse('2026-11-30T18:00:00Z'),offline=false;
 const load=createReleases(async url=>{calls++;if(offline)throw Error('Offline');if(new URL(url).hostname==='store.steampowered.com')return Response.json({results_html:steam,total_count:1});if(new URL(url).hostname==='emerald.xboxservices.com')return Response.json({productSummaries:{},channels:{page:{}}});return Response.json({results:[{hits:[]}]});},{now:()=>clock});
 const [first,second]=await Promise.all([load(),load()]);assert.strictEqual(first,second);assert.equal(calls,16);assert.equal(first.items.length,1);
 await load();assert.equal(calls,16);offline=true;clock+=7200001;const stale=await load();assert.equal(stale.items.length,1);assert.equal(stale.stale,true);assert(stale.sources.every(s=>s.status==='unavailable'));
});
test('La agenda comprime y revalida su JSON público, sin volver a consultar tiendas',async()=>{
 let calls=0;const server=createServer({fetchImpl:async url=>{calls++;if(new URL(url).hostname==='store.steampowered.com')return Response.json({results_html:steam,total_count:1});if(new URL(url).hostname==='emerald.xboxservices.com')return Response.json({productSummaries:{},channels:{page:{}}});return Response.json({results:[{hits:[]}]});}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));try{const url='http://127.0.0.1:'+server.address().port+'/api/releases';const r=await fetch(url,{headers:{'Accept-Encoding':'gzip'}});assert.equal(r.status,200);assert.equal(r.headers.get('Content-Encoding'),'gzip');await r.json();const fetched=calls;assert(fetched>0);assert.match(r.headers.get('Cache-Control'),/max-age=300/);const next=await fetch(url,{headers:{'If-None-Match':r.headers.get('ETag')}});assert.equal(next.status,304);assert.equal(calls,fetched);}finally{await new Promise(r=>server.close(r));}
});
test('La vista semanal carga solo al abrir agenda, pagina los días y respeta móvil y movimiento reducido',async()=>{
 const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({channel:'chrome',headless:true});
 try{const page=await browser.newPage({viewport:{width:1366,height:1000},reducedMotion:'reduce'}),errors=[];let requests=0;page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/**',route=>{if(new URL(route.request().url()).pathname==='/api/releases'){requests++;return route.fulfill({json:{items:Array.from({length:24},(_,i)=>({title:'Lanzamiento '+(i===23?0:i),start:'2026-12-03',platforms:[['pc','xbox','ps','switch'][i%4]],kind:'release',url:'https://store.steampowered.com/app/'+(1000+i),image:'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/620/header.jpg',source:'Tienda oficial'})),checkedAt:Date.parse('2026-11-30'),sources:[{name:'Steam',status:'ok'}]}});}return route.fulfill({json:[]});});
 await page.route('**/suscripciones',route=>route.fulfill({contentType:'text/html',body:renderNewsPage('/suscripciones',new Date('2026-11-30T18:00:00Z'))}));
 await page.goto('http://127.0.0.1:'+server.address().port+'/suscripciones');await expect(page.locator('#suscripciones')).toBeVisible();assert.equal(requests,0);
 await page.getByRole('link',{name:'Calendario',exact:true}).click();await expect(page.locator('#newsLiveStatus')).toContainText('24 lanzamientos');assert.equal(requests,1);
 await page.locator('#newsNextWeek').click();await page.locator('#newsPreviousWeek').click();await page.locator('.calendar-column-date').filter({hasText:'3 de dic'}).click();
 await expect(page.locator('#newsDayEvents .news-event')).toHaveCount(12);const merged=page.locator('#newsDayEvents .news-event').filter({has:page.getByRole('heading',{name:'Lanzamiento 0',exact:true})});await expect(merged).toHaveCount(1);await expect(merged.locator('.news-event-chips')).toContainText('Nintendo Switch');await page.getByRole('button',{name:/Ver más ·/}).click();await expect(page.locator('#newsDayEvents .news-event')).toHaveCount(24);
 await expect(page.locator('#newsCalendarPlatform option[value=android]')).toHaveCount(0);await expect(page.locator('#newsMonthOverview')).toBeHidden();
 for(const width of [1366,390,320]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.locator('#newsCalendar').screenshot({path:'test-results/calendar-week-'+width+'.png'});}
 assert.equal(await page.locator('.calendar-cover-tile[data-kind=sale]').first().evaluate(el=>getComputedStyle(el,'::after').animationName),'none');assert.deepEqual(errors,[]);
 }finally{await browser.close();await new Promise(r=>server.close(r));}
});
