const {test}=require('node:test'),assert=require('node:assert/strict');
const {createAccessCatalog,psItems,nintendoItems,xboxItems,amazonItems,xboxFreeItems,psFreeItems,nintendoFreeItems,plans}=require('../access-catalog.cjs');
const free=require('../assets/js/free-games-model.js');
const {createServer}=require('../server.cjs');
const {chromium,expect}=require('@playwright/test');
const now=Date.parse('2026-12-07T18:00:00Z');
const psRow={conceptId:123,name:'Juego del catálogo',conceptUrl:'https://store.playstation.com/es-mx/concept/123',imageUrl:'https://image.api.playstation.com/game.png',device:['PS5'],releaseDate:'2024-01-01'};
const nsoHTML='<script id="__NEXT_DATA__">'+JSON.stringify({props:{pageProps:{page:{classicGamesData:{NES:[{__entryId:'nes',caption:'Clásico NES',primary:{assetPath:'games/nes'}}],GameCube:[{__entryId:'gc',caption:'Clásico GameCube',primary:{assetPath:'games/gamecube'}}]}}}}})+'</script>';
const product={ProductId:'AAAAAAAAAAAA',ProductType:'Game',Properties:{},LocalizedProperties:[{ProductTitle:'Juego en Game Pass',Images:[{ImagePurpose:'Poster',Uri:'//store-images.s-microsoft.com/game.jpg'}]}],MarketProperties:[{OriginalReleaseDate:'2024-01-01',Markets:['MX']}]};
const psFreeHTML='<img src="https://gmedia.playstation.com/free.jpg"><h3>Juego gratis</h3><a href="/es-mx/games/free-game/">Juega gratis</a><h4>Solo de pago</h4><a href="/es-mx/games/paid/">Comprar</a>';
const xboxFreeHTML='<a class="gameDivLink other" href="https://www.xbox.com/es-MX/games/store/free/AAAAAAAAAAAA"><img src="https://store-images.s-microsoft.com/free.jpg"><h4>Juego gratis</h4></a>';

test('Planes de PS Plus, Nintendo y Game Pass conservan plataforma, modalidad y restricciones de licencia',()=>{
 const monthly=psItems([{games:[psRow,{...psRow,conceptUrl:psRow.conceptUrl.replace('es-mx','en-us')},{...psRow,releaseDate:'2027-01-01'}]}],'plus-monthly-games-list','MX',now);assert.equal(monthly.length,1);assert.equal(monthly[0].access,'monthly');assert(monthly[0].planIds.includes('ps-essential'));assert.equal(monthly[0].deadline,null);
 const extra=psItems([{games:[psRow]}],'plus-games-list','MX',now);assert(!extra[0].planIds.includes('ps-essential'));
 const classics=nintendoItems(nsoHTML,'MX',now);assert.equal(classics.length,2);assert.deepEqual(classics[0].planIds,['nso','nso-expansion']);assert.deepEqual(classics[1].planIds,['nso-expansion']);assert.equal(classics[1].hardware,'Solo Nintendo Switch 2');
 const xbox=xboxItems({Products:[product,{...product,ProductId:'BBBBBBBBBBBB'},{...product,Properties:{IsDemo:true}},{...product,MarketProperties:[{OriginalReleaseDate:'2027-01-01'}]}]},new Map([['AAAAAAAAAAAA',['gp-premium','gp-ultimate']]]),'xbox','MX',now);assert.equal(xbox.length,1);assert(!xbox[0].planIds.includes('gp-essential'));assert(!('price' in xbox[0]));
 const safe=free.official({items:[...monthly,...extra,...classics,...xbox]});assert.equal(free.select(safe,{platform:'ps',plan:'ps-essential',region:'MX',now}).length,1);assert.equal(free.select(safe,{platform:'ps',region:'US',now}).length,0);
});

test('Fuentes gratuitas excluyen demos, DLC y aplicaciones de suscripción; no convierten precios de otros mercados',()=>{
 assert.equal(xboxFreeItems(xboxFreeHTML,'MX',now).length,1);assert.equal(xboxFreeItems(xboxFreeHTML+xboxFreeHTML.replace('Juego gratis','Roblox Windows'),'MX',now).length,1);
 assert.equal(psFreeItems(psFreeHTML,'MX',now).length,1);assert.throws(()=>psFreeItems('<h3>Juego de pago</h3><a href="/es-mx/games/paid/">Comprar</a>','MX',now));
 const hit={objectID:'one',title:'Gratis completo',platform:'Nintendo Switch',url:'/es-mx/store/products/free/',eshopDetails:{productType:'TITLE',currency:'MXN',isPurchasable:true},price:{finalPrice:0,regPrice:0},productImage:'games/free'};
 const rows=nintendoFreeItems([hit,{...hit,title:'Demo'},{...hit,title:'Nintendo Switch Online'},{...hit,price:{finalPrice:0,regPrice:60}},{...hit,eshopDetails:{productType:'TITLE',currency:'USD'}}],'MX',now);assert.equal(rows.length,1);assert.equal(rows[0].category,'f2p');assert.equal(free.official({items:rows}).length,1);
 const restricted=nintendoFreeItems([{...hit,title:'Tetris® 99'},{...hit,title:'F-ZERO™ 99'}],'MX',now);assert.equal(restricted.length,2);for(const item of restricted){assert.equal(item.category,'subscription');assert.deepEqual(item.planIds,['nso','nso-expansion']);assert.match(item.retention,/requiere Nintendo Switch Online/);}
});

test('Amazon separa reclamaciones de PC de streaming y futuros anuncios, sin inventar fechas de cierre',()=>{
 const html='<h2>Included with Prime</h2><p>Now available: Juego de streaming</p><h2>PC:</h2><ul><li>Juego para conservar (December 3, GOG Code)</li><li>Juego futuro (December 29, Epic Games Store)</li></ul>';
 const rows=amazonItems(html,now);assert.equal(rows.length,1);assert.equal(rows[0].access,'claim');assert.equal(rows[0].availability,'announced');assert.equal(rows[0].deadline,null);assert.deepEqual(rows[0].platforms,['pc']);assert.equal(rows[0].planIds[0],'prime');assert.match(rows[0].sourceUrl,/luna-december-2026/);
});

test('Consultas oficiales se comparten durante seis horas y los fallos conservan la fecha de la consulta guardada',async()=>{
 let calls=0,fail=false,time=now;
 const service=createAccessCatalog({now:()=>time,pause:async()=>{},fetchImpl:async url=>{calls++;if(fail)return new Response('',{status:503});const u=new URL(url);if(u.pathname.includes('/editorial/'))return new Response(psFreeHTML);assert.equal(u.hostname,'www.playstation.com');assert.equal(u.searchParams.get('locale'),'es-mx');const id={'plus-monthly-games-list':123,'plus-games-list':456,'plus-classics-list':789}[u.searchParams.get('categoryList')];return Response.json([{games:[{...psRow,conceptId:id,name:'Juego '+id,conceptUrl:'https://store.playstation.com/es-mx/concept/'+id}]}]);}});
 const results=await Promise.all(Array.from({length:8},()=>service.get('ps','MX')));assert.equal(calls,4);assert(results.every(d=>d.items.length===4));await service.get('ps','MX');assert.equal(calls,4);
 fail=true;time+=7*3600000;const stale=await service.get('ps','MX');assert.equal(stale.stale,true);assert.equal(stale.checkedAt,now);assert(stale.sources.every(s=>s.status==='unavailable'));assert.equal(stale.items.length,4);await assert.rejects(service.get('android','MX'),TypeError);
});

test('API valida región y parámetros antes de consultar y el selector de plan funciona en las cuatro plataformas',async()=>{
 const server=createServer({fetchImpl:async()=>{throw Error('Sin red real en esta prueba');}});await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true});
 try{
  assert.equal((await fetch(origin+'/api/access-catalog?platform=android&region=MX')).status,400);assert.equal((await fetch(origin+'/api/access-catalog?platform=ps&region=MX&url=https://evil.test')).status,400);assert.equal((await fetch(origin+'/api/access-catalog?platform=ps&region=MX',{headers:{'Sec-Fetch-Site':'cross-site'}})).status,403);
  const page=await browser.newPage({viewport:{width:1366,height:950}}),errors=[],calls=[];page.on('pageerror',e=>errors.push(e.message));await page.clock.setFixedTime(new Date(now));
  await page.route('**/*',async route=>{const u=new URL(route.request().url());if(u.origin===origin&&!u.pathname.startsWith('/api/'))return route.continue();if(route.request().resourceType()==='image')return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="460" height="240"><rect width="460" height="240" fill="#245268"/></svg>'});if(!u.pathname.startsWith('/api/'))return route.abort();calls.push(u.pathname);
   if(u.pathname==='/api/catalog-index')return route.fulfill({status:404,json:{error:'Catálogo de prueba'}});
   if(u.pathname==='/api/access-catalog'){
    const platform=u.searchParams.get('platform');let items=platform==='ps'?[...psItems([{games:[psRow]}],'plus-monthly-games-list','MX',now),...psItems([{games:[{...psRow,conceptId:456,name:'Solo Extra'}]}],'plus-games-list','MX',now),...psFreeItems(psFreeHTML,'MX',now)]:platform==='switch'?nintendoItems(nsoHTML,'MX',now):xboxItems({Products:[product]},new Map([['AAAAAAAAAAAA',platform==='pc'?['gp-pc']:['gp-ultimate']]]),platform,'MX',now);
    if(platform==='pc')items.push(...amazonItems('<h2>PC:</h2><ul><li>Regalo con Prime (December 3, GOG Code)</li></ul>',now));
    return route.fulfill({json:{items,platform,region:'MX',plans,sources:[{name:'Fuente oficial',status:'ok'}],checkedAt:now}});
   }return route.fulfill({json:[]});
  });
  await page.goto(origin+'/?plataforma=pc');await page.locator('[data-chip=free]').click();await expect(page.locator('#gamesGrid .free-card')).toHaveCount(2);await page.locator('[data-free-category=subscription]').click();await expect(page.locator('#freePlan')).toBeVisible();
  let before=calls.length;await page.locator('#freePlan').selectOption('prime');await expect(page.locator('#gamesGrid .free-card')).toHaveCount(1);await expect(page.locator('.free-card')).toContainText('Anuncio internacional');assert.equal(calls.length,before);
  for(const [platform,plan,count]of [['ps','ps-essential',1],['switch','nso',1],['xbox','gp-ultimate',1]]){await page.locator('[data-ecosystem='+platform+']').click();await page.locator('[data-free-category=subscription]').click();await expect(page.locator('#freePlan option[value="'+plan+'"]').first()).toBeAttached();before=calls.length;await page.locator('#freePlan').selectOption(plan);await expect(page.locator('#gamesGrid .free-card')).toHaveCount(count);assert.equal(calls.length,before);for(const width of [320,390,1366]){await page.setViewportSize({width,height:950});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),platform+' '+width);}}
  await page.locator('[data-ecosystem=switch]').click();await page.locator('[data-free-category=subscription]').click();await page.locator('#freePlan').selectOption('nso-expansion');await expect(page.locator('#gamesGrid')).toContainText('Solo Nintendo Switch 2');assert.deepEqual(errors,[]);
 }finally{await browser.close();await new Promise(r=>server.close(r));}
});
