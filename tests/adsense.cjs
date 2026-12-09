const {test}=require('node:test'),assert=require('node:assert/strict');
const {chromium,expect}=require('@playwright/test');
const {createServer}=require('../server.cjs');
const {adScript}=require('../adsense.cjs');
const http=require('node:http');
function production(url){return new Promise((resolve,reject)=>{http.get(url,{headers:{Host:'salesplataforms.onrender.com','Accept-Encoding':'identity'}},r=>{const parts=[];r.on('data',p=>parts.push(p));r.on('end',()=>resolve(new Response(Buffer.concat(parts),{status:r.statusCode,headers:r.headers})));r.on('error',reject);}).on('error',reject);});}
test('AdSense usa el editor correcto y nonce único; ads.txt es público y las páginas de privacidad no cargan anuncios',async()=>{
 const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{const base='http://127.0.0.1:'+server.address().port;let prior;
  for(const path of ['/','/radar-mexico','/como-comparamos']){
   const response=await production(base+path),html=await response.text(),policy=response.headers.get('content-security-policy');
   assert.equal(response.status,200);assert.equal(html.split(adScript).length-1,1,path);assert.match(html,/<head>[\s\S]*adsbygoogle.js[\s\S]*<\/head>/);
   const nonce=policy.match(/'nonce-([^']+)'/)[1];assert(nonce!==prior);prior=nonce;assert.match(policy,/'strict-dynamic'/);assert(!/script-src[^;]*unsafe-inline/.test(policy));
   for(const tag of html.matchAll(/<script\b[^>]*>/g))assert(tag[0].includes('nonce="'+nonce+'"'),tag[0]);
   if(path==='/'){for(const id of ['homeShowcase','homeAgenda'])assert.match(html,new RegExp('<section[^>]*class="[^"]*google-anno-skip[^"]*"[^>]*id="'+id+'"'));}
   assert.equal(response.headers.get('cache-control'),'no-store');assert.equal(response.headers.get('etag'),null);
  }
  const txt=await fetch(base+'/ads.txt');assert.equal(txt.status,200);assert.match(txt.headers.get('content-type'),/^text\/plain/);assert.equal((await txt.text()).trim(),'google.com, pub-3694361139232800, DIRECT, f08c47fec0942fa0');
  for(const path of ['/privacidad','/contacto','/eliminar-datos','/lista-compartida','/novedades','/calendario','/suscripciones'])assert(!(await (await production(base+path)).text()).includes(adScript));
  assert(!(await (await fetch(base)).text()).includes(adScript));
  assert((await (await fetch(base+'/privacidad')).text()).includes('RadarPlay utiliza Google AdSense'));
 }finally{await new Promise(r=>server.close(r));}
});
test('El código de anuncios y sus scripts dependientes funcionan con CSP sin generar impresiones reales',async()=>{
 const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({channel:'chrome',headless:true});
 try{const base='http://127.0.0.1:'+server.address().port,page=await browser.newPage();let requests=0;const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route(base+'/',async route=>{const r=await production(base);await route.fulfill({status:200,headers:Object.fromEntries(r.headers),body:await r.text()});});
  await page.route('https://pagead2.googlesyndication.com/**',route=>{requests++;return route.fulfill({contentType:'application/javascript',body:route.request().url()===adScript?"const s=document.createElement('script');s.src='https://pagead2.googlesyndication.com/pagead/test-child.js';document.head.append(s);":"window.adsenseIntegrationReady=true;"});});
  await page.route('**/api/**',route=>route.fulfill({json:[]}));
  await page.goto(base);await page.waitForFunction(()=>window.adsenseIntegrationReady===true);assert.equal(requests,2);await expect(page.locator('#gamesGrid')).toBeAttached();await expect(page.locator('.home-calendar-callout')).toHaveClass(/google-anno-skip/);assert(await page.locator('.showcase-rails').evaluate(e=>Boolean(e.closest('.google-anno-skip'))));assert(await page.locator('#homeAgenda').evaluate(e=>e.classList.contains('google-anno-skip')));assert.equal(await page.locator('#homeNewsList').evaluate(e=>Boolean(e.closest('.google-anno-skip'))),false);assert.deepEqual(errors,[]);
 }finally{await browser.close();await new Promise(r=>server.close(r));}
});
