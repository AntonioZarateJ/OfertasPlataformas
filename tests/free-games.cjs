const {test}=require('node:test'),assert=require('node:assert/strict');
const {chromium,expect}=require('@playwright/test');
const model=require('../assets/js/free-games-model.js');
const {createServer}=require('../server.cjs');
const now=Date.parse('2026-12-07T18:00:00Z');
const gift={id:1,title:'Regalo de prueba',type:'Game',status:'Active',description:'Claim your free copy and keep it forever.',platforms:'PC, Steam',image:'https://images.example.com/game.jpg',open_giveaway_url:'https://store.steampowered.com/app/123/',gamerpower_url:'https://www.gamerpower.com/game',end_date:'2026-12-09 12:00:00'};

test('Modalidades dan prioridad a suscripción y prueba; no deducen regalos permanentes del precio cero',()=>{
 assert.equal(model.classify({...gift,description:'Free to keep with Prime Gaming'}).category,'subscription');
 assert.equal(model.classify({...gift,description:'Free weekend. Free-to-play access until Sunday.'}).category,'trial');
 assert.equal(model.classify({...gift,description:'Free-to-play. No subscription required.'}).category,'f2p');
 assert.equal(model.classify({...gift,description:'Free-to-play. No Game Pass required.'}).category,'f2p');
 assert.equal(model.classify({...gift,description:'Free-to-play. Does not require a subscription.'}).category,'f2p');
 assert.equal(model.classify({...gift,description:'Free-to-play. No requiere suscripción.'}).category,'f2p');
 assert.equal(model.classify({...gift,description:'Free weekend for Xbox Game Pass subscribers.'}).access,'trial');
 assert.equal(model.classify(gift).category,'keep');assert.equal(model.classify({title:'Juego a $0'}).category,'unknown');
 assert.equal(model.cheapshark([{title:'Juego',dealID:'one',salePrice:0,normalPrice:60,savings:100}])[0].category,'unknown');
 assert.equal(model.cheapshark([{title:'Juego',dealID:'one',salePrice:'',normalPrice:60}]).length,0);
 assert.equal(model.freeToGame([{id:1,title:'F2P',platform:'PC (Windows)',game_url:'https://game.example.com/',thumbnail:'https://example.com/game.jpg'}])[0].category,'f2p');
});

test('Vencimientos sin zona no inventan horas; conserva el día mexicano y descarta plataformas móviles, enlaces inseguros, loot y fechas pasadas',()=>{
 const rows=model.gamerPower([gift,{...gift,id:2,end_date:'2026-12-06'},{...gift,id:3,type:'Loot'},{...gift,id:4,platforms:'Android, iOS'},{...gift,id:5,open_giveaway_url:'javascript:alert(1)'},{...gift,id:6,status:'Expired'},{...gift,id:7,start_date:'2026-12-10'}],now);
 assert.equal(rows.length,1);assert.equal(rows[0].deadline.at,null);assert.deepEqual(rows[0].platforms,['pc']);
 assert(model.active({end_date:'2026-12-06'},Date.parse('2026-12-07T02:00:00Z')));
 assert(!model.active({end_date:'2026-12-07T17:00:00Z'},now));assert.equal(model.deadline('2026-02-31'),null);
 assert.deepEqual(model.platforms('Nintendo Switch'),['switch']);assert.deepEqual(model.platforms('PC, Xbox Series X|S, PlayStation 5, Nintendo Switch'),['pc','xbox','ps','switch']);
 assert.equal(model.url('https://name:secret@game.example.com'), '');
});

test('El catálogo free-to-play comparte consulta y caché, valida parámetros y mantiene el destino fijo',async()=>{
 let calls=0;const server=createServer({fetchImpl:async url=>{calls++;assert.equal(url,'https://www.freetogame.com/api/games?platform=windows&sort-by=popularity');return Response.json([{id:1,title:'Juego F2P',platform:'PC (Windows)',game_url:'https://game.example.com/'}]);}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 try{const responses=await Promise.all(Array.from({length:5},()=>fetch(origin+'/api/free-to-play').then(r=>r.json())));assert(responses.every(rows=>rows[0].id===1));await fetch(origin+'/api/free-to-play');assert.equal(calls,1);assert.equal((await fetch(origin+'/api/free-to-play?url=https://evil.test')).status,400);assert.equal(calls,1);}finally{await new Promise(r=>server.close(r));}
});

test('Cuatro plataformas filtran modalidades sin peticiones; suscripción no se presenta como regalo y enlaces generales no inflan juegos',async()=>{
 const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL||'chrome'});
 try{
  const page=await browser.newPage({viewport:{width:1366,height:950}}),errors=[];let queries=0;page.on('pageerror',e=>errors.push(e.message));await page.clock.setFixedTime(new Date(now));
  const gifts=['PC, Steam','Xbox Series X|S','PlayStation 5','Nintendo Switch'].flatMap((platforms,i)=>[
   {...gift,id:i*10+1,title:'Regalo '+i,platforms},
   {...gift,id:i*10+2,title:'Prueba '+i,platforms,description:'Free weekend trial.'},
   {...gift,id:i*10+3,title:'Incluido '+i,platforms,description:'Free to keep with Prime Gaming subscription.'},
   {...gift,id:i*10+4,title:'Permanente '+i,platforms,description:'Free-to-play with optional purchases.'}
  ]);
  let unavailable=false;
  await page.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin===origin&&!u.pathname.startsWith('/api/'))return route.continue();if(route.request().resourceType()==='image')return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="460" height="240"><rect width="460" height="240" fill="#16475a"/><text x="20" y="130" fill="#afffe0" font-size="30">Portada de prueba</text></svg>'});if(!u.pathname.startsWith('/api/'))return route.abort();queries++;
   if(u.pathname==='/api/giveaways')return unavailable?route.fulfill({status:503,json:{error:'Prueba de fuente caída'}}):route.fulfill({json:[...gifts,{...gift,id:900,title:'Vencido',end_date:'2026-12-01'}]});
   if(u.pathname==='/api/free-to-play')return route.fulfill({json:[{id:50,title:'Otro F2P',platform:'PC (Windows)',game_url:'https://game.example.com/',thumbnail:'https://images.example.com/f2p.jpg'}]});
   if(u.pathname==='/api/catalog-index')return route.fulfill({status:404,json:{error:'Catálogo clásico de prueba'}});
   return route.fulfill({json:[]});
  });
  await page.goto(origin+'/?plataforma=pc');await page.locator('[data-chip=free]').click();await expect(page.locator('#gamesGrid .free-card')).toHaveCount(5);await expect(page.locator('#freeDirectories')).toBeVisible();await expect(page.locator('#gamesGrid')).not.toContainText('Vencido');
  for(const platform of ['pc','xbox','ps','switch']){
   if(platform!=='pc')await page.locator('[data-ecosystem="'+platform+'"]').click();
   await expect(page.locator('#freeShelf')).toBeVisible();const before=queries;
   for(const category of ['keep','trial','f2p','subscription']){await page.locator('[data-free-category="'+category+'"]').click();const cards=page.locator('#gamesGrid .free-card');await expect(cards).toHaveCount(category==='f2p'&&platform==='pc'?2:1);await expect(cards.first()).toHaveAttribute('data-free-kind',category);if(category==='subscription'){await expect(cards).toContainText('plan de pago');await expect(cards.locator('.price-box')).toHaveCount(0);}assert.equal(queries,before);}
   for(const width of [320,390,1366]){await page.setViewportSize({width,height:950});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),platform+' '+width);}
  }
  await page.setViewportSize({width:1366,height:950});await page.locator('[data-ecosystem=pc]').click();await page.locator('[data-free-category=all]').click();await page.locator('#freeShelf').scrollIntoViewIfNeeded();await page.screenshot({path:'test-results/lote4-free-desktop.png',fullPage:true});
  await page.setViewportSize({width:390,height:844});await page.screenshot({path:'test-results/lote4-free-mobile.png',fullPage:true});
  unavailable=true;await page.evaluate(()=>{responseCache.clear();freeFetchedAt=0;return loadFreeGamesMode();});await expect(page.locator('#freeSourceStatus')).toContainText('Consulta parcial');await expect(page.locator('#gamesGrid .free-card')).toHaveCount(5);
  await page.setViewportSize({width:1366,height:950});await page.locator('[data-free-plat=steam]').click();await expect(page.locator('#gamesGrid .free-card')).toHaveCount(4);await page.locator('[data-chip=top]').click();await expect(page.locator('#freeShelf')).toBeHidden();await expect(page.locator('#freeDirectories')).toBeHidden();assert.deepEqual(errors,[]);
 }finally{await browser.close();await new Promise(r=>server.close(r));}
});
