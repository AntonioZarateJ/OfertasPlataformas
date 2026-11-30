const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {createServer}=require('../server.cjs');
const {renderNewsPage}=require('../news.cjs');
const {agendaSummary}=require('../agenda-summary.cjs');
const {events}=require('../news-data.cjs');
const {chromium,expect}=require('@playwright/test');

test('La agenda tiene anuncios oficiales para las cinco plataformas y un resumen pequeño',async()=>{
 const today=Date.parse('2026-11-30'),limit=Date.parse('2027-03-01');
 for(const platform of ['pc','xbox','ps','switch','android']){
  assert(events.filter(e=>e.kind==='release'&&e.platforms.includes(platform)&&Date.parse(e.start)>=today&&Date.parse(e.start)<limit).length>=2,platform);
 }
 const data=agendaSummary(new Date('2026-11-30T18:00:00Z'));
 assert.equal(data.days.length,7);assert.equal(data.items.length,3);
 assert(Buffer.byteLength(JSON.stringify(data))<5000);
 const server=createServer({fetchImpl:async()=>{throw Error('No debe consultar tiendas');}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{const response=await fetch('http://127.0.0.1:'+server.address().port+'/api/agenda');assert.equal(response.status,200);}finally{await new Promise(r=>server.close(r));}
});

test('Inicio muestra fechas; el calendario filtra, navega y exporta una fecha sin desbordarse',async()=>{
 const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const root='http://127.0.0.1:'+server.address().port;
  const page=await browser.newPage({viewport:{width:1366,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/api/**',route=>{
   if(new URL(route.request().url()).pathname==='/api/agenda')return route.fulfill({json:agendaSummary(new Date('2026-11-30T18:00:00Z'))});
   return route.fulfill({json:['/api/deals','/api/stores'].includes(new URL(route.request().url()).pathname)?[]:{}});
  });
  await page.route('**/calendario*',route=>route.fulfill({contentType:'text/html',body:renderNewsPage('/calendario',new Date('2026-11-30T18:00:00Z'))}));
  await page.goto(root);
  await expect(page.locator('#homeAgenda')).toBeVisible();
  await expect(page.locator('.home-agenda-days a')).toHaveCount(7);
  await expect(page.locator('.home-agenda-items a')).toHaveCount(3);
  await expect(page.locator('.catalog-discovery a[href="/suscripciones"]')).toHaveCount(1);
  await expect(page.getByText('Colección de juegos',{exact:true})).toHaveCount(0);
  await page.screenshot({path:'test-results/home-agenda-desktop.png'});
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.screenshot({path:'test-results/home-agenda-mobile.png'});
  await page.goto(root+'/calendario?dia=2026-12-03');
  await expect(page.locator('#calendario')).toBeVisible();
  await expect(page.locator('#newsMonthTitle')).toHaveText('diciembre de 2026');
  await expect(page.locator('#newsDayEvents')).toContainText('Rayman Legends Retold');
  const rayman=page.locator('#newsDayEvents .news-event').filter({has:page.getByRole('heading',{name:'Rayman Legends Retold',exact:true})});
  await rayman.getByText('Qué debes saber',{exact:true}).click();await expect(rayman.locator('.news-event-details ul')).toBeVisible();
  const download=page.waitForEvent('download');await rayman.getByRole('button',{name:'Guardar fecha'}).click();
  const contents=await fs.readFile(await (await download).path(),'utf8');
  assert.match(contents,/DTSTART;VALUE=DATE:20261203/);assert.match(contents,/DTEND;VALUE=DATE:20261204/);assert.match(contents,/SUMMARY:Rayman Legends Retold/);
  await page.locator('#newsCalendarPlatform').selectOption('pc');
  await page.getByRole('button',{name:/Próxima fecha/}).click();
  await expect(page.locator('#newsDayEvents')).toContainText('Petit Planet');
  await page.getByRole('button',{name:/Eventos y extras/}).click();
  await expect(page.locator('#newsDayEvents')).not.toContainText('Petit Planet');
  await page.locator('#newsCalendarPlatform').selectOption('');
  await page.getByRole('button',{name:'Ver mes',exact:true}).click();
  await page.locator('#newsMonthGrid').getByRole('button',{name:/, 10 de diciembre de 2026/}).click();
  await expect(page.locator('#newsDayEvents')).toContainText('The Game Awards 2026');
  await page.setViewportSize({width:1366,height:1000});await page.locator('#newsCalendar').screenshot({path:'test-results/agenda-desktop.png'});
  for(const width of [390,320]){
   await page.setViewportSize({width,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await page.locator('#newsCalendar').screenshot({path:`test-results/agenda-${width}.png`});
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close();await new Promise(r=>server.close(r));}
});
