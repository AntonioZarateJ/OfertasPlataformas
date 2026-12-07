const {test}=require('node:test'),assert=require('node:assert/strict');
const {chromium}=require('@playwright/test');
const {createServer}=require('../server.cjs');
const {renderProduct,steamQuote}=require('../product-pages.cjs');
const {productPagePath}=require('../assets/js/product-links.js');
const fs=require('node:fs/promises'),path=require('node:path');
const quote={id:'demo',title:'Juego de prueba · Edición completa',store:'PlayStation Store',platform:'ps',region:'MX',price:349,currency:'MXN',edition:'PS5',image:'/assets/brand/radarplay.svg',url:'https://store.playstation.com/es-mx/product/demo'};
const data={platform:'ps',region:'MX',path:productPagePath(quote,'ps','MX'),selected:quote,offers:[quote],editions:[],checkedAt:Date.now()};
test('HTTP de fichas y alertas protege métodos, consentimiento, ejecución y baja; interfaz usable en móvil',async()=>{
 let actions=[],runs=0;const alerts={ready:true,canUnsubscribe:true,start(){},stop(){},async identify(value){if(value!=='Bearer '+('t'.repeat(120)))throw Object.assign(Error('Inicia sesión'),{status:401});return {uid:'test',email:'owner@example.test'};},async list(){return [];},async manage(user,body){actions.push(body);return [{id:'a'.repeat(64),product:body.product,target:body.target}];},async unsubscribe(value){return value==='signed-test';},async run(){runs++;}};
 const products={load:async p=>p===data.path?data:null,render:renderProduct,remember(){},paths:()=>[data.path]};
 const server=createServer({alertService:alerts,productService:products,fetchImpl:async()=>{throw Error('Ningún proveedor real en esta prueba');}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
 let browser;try{
  const response=await fetch(origin+data.path),html=await response.text();assert.equal(response.status,200);assert.match(response.headers.get('content-security-policy'),/nonce-/);assert.match(html,/application\/ld\+json/);assert(!html.includes('adsbygoogle.js'));assert.equal((await fetch(origin+data.path,{method:'HEAD'})).status,200);
  assert.equal((await fetch(origin+'/juego/ps/mx/playstation/bad/desconocido')).status,404);assert((await(await fetch(origin+'/sitemap.xml')).text()).includes(data.path));
  assert.equal((await fetch(origin+'/api/price-alerts')).status,401);
  const headers={Authorization:'Bearer '+('t'.repeat(120)),'Content-Type':'application/json'};
  assert.equal((await fetch(origin+'/api/price-alerts',{method:'POST',headers:{...headers,Origin:'https://foreign.test'},body:'{}'})).status,403);
  assert.equal((await fetch(origin+'/api/price-alerts',{method:'POST',headers,body:'null'})).status,400);
  assert.equal((await fetch(origin+'/api/price-alerts',{method:'POST',headers,body:JSON.stringify({padding:'x'.repeat(17000)})})).status,413);
  assert.equal((await fetch(origin+'/api/price-alerts/run',{method:'POST'})).status,403);assert.equal(runs,0);
  assert.equal((await fetch(origin+'/api/deals',{method:'POST'})).status,405);
  alerts.ready=false;
  assert.equal((await fetch(origin+'/api/price-alerts/unsubscribe',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:'signed-test'})})).status,200);
  alerts.ready=true;
  browser=await chromium.launch({headless:true,...(process.env.BROWSER_CHANNEL?{channel:process.env.BROWSER_CHANNEL}:{})});const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  for(const width of [320,390,1366]){await page.setViewportSize({width,height:900});await page.goto(origin+data.path);await page.locator('#productHistory').waitFor();assert(await page.locator('h1').isVisible());assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}
  await fs.mkdir(path.resolve(__dirname,'../test-results'),{recursive:true});await page.screenshot({path:path.resolve(__dirname,'../test-results/commerce-product-desktop.png'),fullPage:true});
  await page.setViewportSize({width:390,height:844});await page.screenshot({path:path.resolve(__dirname,'../test-results/commerce-product-mobile.png'),fullPage:true});
  await page.addScriptTag({content:'function requestJSON(){return Promise.resolve({alerts:{enabled:true}})}; function nativeMoney(n,c){return n+" "+c}; window.currentAccount={uid:"test",emailVerified:true,getIdToken:async()=>"'+('t'.repeat(120))+'"};'});
  await page.addScriptTag({url:origin+'/assets/js/commerce-ui.js'});
  await page.evaluate(async()=>{const panel=document.createElement('section');panel.id='testAlert';panel.innerHTML='<input type="number" value="300">';document.querySelector('main').prepend(panel);await attachEmailAlert(panel,{platform:'ps',region:'MX',id:'demo',title:'Juego de prueba',store:'PlayStation Store',currency:'MXN'},()=>300);});
  const check=page.locator('#testAlert input[type=checkbox]');await check.check();await page.waitForFunction(()=>document.querySelector('#testAlert [role=status]').textContent.includes('Aviso activo'));assert.equal(actions.length,1);assert.equal(actions[0].consent,true);assert.equal(actions[0].target,300);assert.equal(actions[0].email,undefined);
  await check.uncheck();await page.waitForFunction(()=>document.querySelector('#testAlert [role=status]').textContent.includes('cancelado'));assert.equal(actions[1].action,'remove');assert.equal(errors.length,0,errors.join('\n'));
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
});
test('La ficha de un paquete Steam usa el ID y precio regional propios sin depender del buscador',async()=>{
 const html='<div class="game_area_purchase_game_wrapper"><h1>Comprar Paquete especial</h1><div data-ds-bundleid="123" data-price-final="5091"><div class="discount_final_price">Mex$ 50.91</div></div></div>';
 let calls=0;const q=await steamQuote('bundle:123','MX',async url=>{calls++;assert.equal(url,'https://store.steampowered.com/bundle/123/?cc=mx&l=spanish');return new Response(html);});assert.equal(q.price,50.91);assert.equal(q.id,'bundle:123');assert.equal(q.variantType,'bundle');assert.equal(calls,1);assert.equal(await steamQuote('bundle:999','MX',async()=>new Response(html)),null);assert.equal(await steamQuote('bundle:123','US',async()=>new Response(html)),null);
});
