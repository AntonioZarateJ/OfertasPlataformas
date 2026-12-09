const {test}=require('node:test'),assert=require('node:assert/strict');
const {chromium,expect}=require('@playwright/test');
const {createServer}=require('../server.cjs');
const {homeShowcase}=require('../home-showcase.cjs');
const fs=require('node:fs/promises');
const now=new Date('2026-12-07T18:00:00Z');
test('Portada limita fechas, une plataformas y nunca inventa precios ni consulta tiendas',async()=>{
 const base={kind:'release',title:'Juego anunciado',image:'https://example.test/game.jpg',url:'https://publisher.test/announcement',platforms:['pc'],start:'2026-12-09'};
 const data=homeShowcase(now,[base,{...base,platforms:['ps']},{...base,start:'2026-12-01',title:'Publicado'},{...base,title:'Muy lejano',start:'2027-08-01'},{...base,title:'Fecha inválida',start:'2026-02-30'},{...base,title:'Sin imagen',image:''},{...base,title:'Otro protocolo',url:'javascript:alert(1)'},{...base,title:'Oferta',kind:'sale'}]);
 assert.equal(data.upcoming.length,1);assert.deepEqual(data.upcoming[0].platforms,['pc','ps']);assert.equal(data.recent.length,1);assert.equal(data.upcoming[0].price,undefined);assert.equal(data.upcoming[0].href,'/calendario?dia=2026-12-09');
 const full=homeShowcase(now);assert(Buffer.byteLength(JSON.stringify(full))<18000);assert(full.upcoming.length<=16);
 const server=createServer({fetchImpl:async()=>{throw Error('No se consulta una tienda para la portada');}});await new Promise(r=>server.listen(0,'127.0.0.1',r));try{const r=await fetch('http://127.0.0.1:'+server.address().port+'/api/home-showcase');assert.equal(r.status,200);assert(Array.isArray((await r.json()).upcoming));}finally{await new Promise(r=>server.close(r));}
});
test('Carrusel del HOME navega sin consultas, admite cuatro plataformas, móvil y movimiento reducido',async()=>{
 const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,channel:'chrome'});try{
  const page=await browser.newPage({viewport:{width:1366,height:1100}}),errors=[],calls=[];page.on('pageerror',e=>errors.push(e.message));
  const fixtures=['pc','xbox','ps','switch'].flatMap((p,i)=>[1,2,3].map(n=>({kind:'release',title:p+' · Anuncio '+n,start:'2026-12-'+(8+n),platforms:[p],image:origin+'/assets/brand/radarplay.svg',href:'/calendario?dia=2026-12-'+(8+n)})));
  const agenda={upcoming:fixtures,recent:fixtures.map(q=>({...q,title:q.title+' reciente',start:'2026-12-03',href:'/calendario?dia=2026-12-03'}))};
  await page.route('**/*',async route=>{const u=new URL(route.request().url());if(u.origin!==origin)return route.abort();if(!u.pathname.startsWith('/api/'))return route.continue();calls.push(u.pathname);
   if(u.pathname==='/api/home-showcase')return route.fulfill({json:agenda});
   if(u.pathname==='/api/showcase-featured')return route.fulfill({json:{platform:u.searchParams.get('platform'),region:u.searchParams.get('region'),items:[{id:'42',title:'Oferta '+u.searchParams.get('platform'),price:100,regular:200,currency:u.searchParams.get('region')==='MX'?'MXN':'USD',image:origin+'/assets/brand/radarplay.svg',store:'Steam'}]}});
   if(u.pathname==='/api/deals')return route.fulfill({json:[{gameID:'42',title:'Juego con oferta',thumb:origin+'/assets/brand/radarplay.svg',storeID:'7',dealID:'offer',salePrice:'5',normalPrice:'20',savings:'75'}]});
   if(u.pathname==='/api/console-catalog'){const p=u.searchParams.get('platform'),r=u.searchParams.get('region'),q={id:p+'-one',title:'Juego '+p,image:origin+'/assets/brand/radarplay.svg',store:p==='xbox'?'Xbox Store':p==='ps'?'PlayStation Store':'Nintendo eShop',kind:'official',price:r==='MX'?400:25,regular:r==='MX'?800:50,discount:50,currency:r==='MX'?'MXN':'USD',url:'https://example.test/game',edition:p};return route.fulfill({json:{items:[q],platform:p,region:r,sources:[{name:q.store,status:'ok'}],scope:'Catálogo de prueba',next:null,checkedAt:Date.now()}});}
   if(u.pathname==='/api/stores')return route.fulfill({json:[{storeID:'7',storeName:'GOG'}]});
   if(u.pathname==='/api/exchange-rates')return route.fulfill({json:{rates:{USD:1,MXN:20}}});
   return route.fulfill({json:u.pathname==='/api/giveaways'?[]:{}});
  });
  await page.goto(origin);await expect(page.locator('#homeShowcase')).toBeVisible();await expect(page.locator('.showcase-thumbs button')).toHaveCount(12);await expect(page.locator('.showcase-price')).toContainText('MXN');await expect(page.locator('.showcase-chips')).toContainText('Steam');
  await expect(page.locator('.showcase-price')).toContainText('MXN');await page.evaluate(()=>document.activeElement.blur());await page.mouse.move(0,0);const queryCount=()=>calls.filter(p=>['/api/home-showcase','/api/deals','/api/console-catalog'].includes(p)).length;const autoQueries=queryCount();const autoTitle=await page.locator('.showcase-copy h2').textContent();await expect(page.locator('#homeShowcase')).toHaveAttribute('data-playing','true');await expect.poll(()=>page.locator('.showcase-copy h2').textContent(),{timeout:7000}).not.toBe(autoTitle);assert.equal(queryCount(),autoQueries);await page.locator('.showcase-thumbs button').first().click();const before=queryCount();await page.locator('[data-showcase-next]').click();assert.equal(queryCount(),before);await expect(page.locator('.showcase-count')).toHaveText('2 / 12');
  await page.locator('.showcase-stage').focus();await page.keyboard.press('ArrowRight');await expect(page.locator('.showcase-count')).toHaveText('3 / 12');
  await page.locator('[data-showcase-pause]').click();await expect(page.locator('[data-showcase-pause]')).toHaveAttribute('aria-pressed','true');
  await page.locator('#predictiveSearchInput').fill('Busqueda');await expect(page.locator('#homeSearchChoices a')).toHaveCount(4);await expect(page.locator('.showcase-stage')).toBeVisible();await page.locator('#predictiveSearchInput').fill('');
  await fs.mkdir('test-results',{recursive:true});await page.screenshot({path:'test-results/showcase-desktop.png',fullPage:true});
  for(const width of [320,390,768]){await page.setViewportSize({width,height:900});await page.evaluate(()=>scrollTo(0,0));assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Ancho '+width);if(width===390){const previous=await page.locator('.showcase-count').textContent();await page.locator('.showcase-stage').dispatchEvent('pointerdown',{pointerType:'touch',clientX:260,clientY:400});await page.locator('.showcase-stage').dispatchEvent('pointerup',{pointerType:'touch',clientX:90,clientY:405});assert.notEqual(await page.locator('.showcase-count').textContent(),previous);await page.locator('[data-showcase-tab=recent]').click();await expect(page.locator('.showcase-rail-recent')).toBeVisible();await expect(page.locator('.showcase-rail-upcoming')).toBeHidden();await page.screenshot({path:'test-results/showcase-mobile.png',fullPage:true});}}
  await page.emulateMedia({reducedMotion:'reduce'});await expect(page.locator('[data-showcase-pause]')).toBeDisabled();await expect(page.locator('#homeShowcase')).toHaveAttribute('data-playing','false');assert.deepEqual(errors,[]);
 }finally{await browser.close();await new Promise(r=>server.close(r));}
});
