const {test}=require('node:test'),assert=require('node:assert/strict');
const {createServer}=require('../server.cjs');
const {verifyPublication}=require('../scripts/verificar-publicacion.cjs');
test('La publicación verifica las páginas de los ocho lotes, los archivos desplegados y la privacidad sin consultar tiendas',async()=>{
 let calls=0;const server=createServer({fetchImpl:async()=>{calls++;throw Error('No consultar tiendas');}});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{const origin='http://127.0.0.1:'+server.address().port,report=await verifyPublication(origin);assert.deepEqual(report.results.filter(r=>!r.ok),[]);assert.equal(calls,0);
 const lineEndings=await verifyPublication(origin,{fetchImpl:async(url,options)=>{const response=await fetch(url,options);return String(url).endsWith('.js')?new Response((await response.text()).replace(/\r?\n/g,'\r\n'),{headers:response.headers}):response;}});assert.equal(lineEndings.ok,true);
 const outdated=await verifyPublication(origin,{fetchImpl:async(url,options)=>new URL(url).pathname==='/assets/js/coupon-directory.js'?new Response('versión anterior'):fetch(url,options)});assert.equal(outdated.ok,false);assert.deepEqual(outdated.results.filter(r=>!r.ok).map(r=>r.route),['/assets/js/coupon-directory.js']);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});
