const {test}=require('node:test'),assert=require('node:assert/strict');
const {compatibleOffer,productIdentity}=require('../commerce-rules.cjs');
const {readCoupons,applyCoupon}=require('../coupons.cjs');
const {createPartnerFeeds,parseCSV}=require('../partner-feeds.cjs');
const {createProductPages,renderProduct}=require('../product-pages.cjs');
const {createPriceAlerts}=require('../price-alerts.cjs');
const {productPagePath}=require('../assets/js/product-links.js');
const now=Date.parse('2026-12-07T18:00:00Z');
const game={id:'base',title:'Juego base',platform:'ps',region:'MX',price:400,regular:500,currency:'MXN',store:'PlayStation Store',edition:'PS5',kind:'official',url:'https://store.playstation.com/es-mx/product/base',image:'https://image.api.playstation.com/base.jpg'};
test('Comparación conserva moneda, región, hardware y tipo; no mezcla cuentas, DLC ni conversiones',()=>{
 const context={platform:'ps',region:'MX'};assert(compatibleOffer(game,game,context));assert(!compatibleOffer({...game,currency:'USD'},game,context));assert(!compatibleOffer({...game,edition:'PS4'},game,context));assert(!compatibleOffer({...game,productType:'addon'},game,context));assert(!compatibleOffer({...game,title:'Juego Steam Account'},game,context));assert(!compatibleOffer({...game,kind:'external',edition:'PS5 Europe'},game,context));assert(compatibleOffer({...game,kind:'external',edition:'PS5 LATAM'},game,context));assert.notEqual(productIdentity('Juego Deluxe Edition'),productIdentity('Juego'));assert.equal(productIdentity('Dragon Ball Fighter Z Steam Key LATAM'),productIdentity('Dragon Ball FighterZ'));
});
test('Los cupones reales requieren ámbito exacto, comprobación reciente y vencimiento; no alteran el precio observado',()=>{
 const coupon={code:'REAL10',store:game.store,platform:'ps',region:'MX',currency:'MXN',productIds:['base'],percent:10,checkedAt:'2026-12-06T18:00:00Z',expiresAt:'2026-12-10T18:00:00Z',verification:'tested',conditions:'Solo producto y región indicados.',source:'https://store.playstation.com/promocion',privateToken:'must-not-be-public'};
 const rows=readCoupons({RADAR_COUPONS_JSON:JSON.stringify([coupon,{...coupon,code:'OLD',checkedAt:'2026-11-01'},{...coupon,code:'BAD',percent:101},{...coupon,code:'EXPIRED',expiresAt:'2026-12-01'}])},now);assert.equal(rows.length,1);assert.equal(rows[0].privateToken,undefined);const q=applyCoupon(game,'ps','MX',rows);assert.equal(q.price,400);assert.equal(q.coupon.subtotal,360);assert.equal(q.comparisonPrice,360);assert(!applyCoupon({...game,id:'deluxe'},'ps','MX',rows).coupon);assert(!applyCoupon(game,'xbox','MX',rows).coupon);assert(!applyCoupon(game,'ps','US',rows).coupon);
});
test('Feeds autorizados comparten consulta, limitan el tamaño y rechazan precios de otra región, cuentas y destinos privados',async()=>{
 assert.equal(parseCSV('id,title\n1,"Juego, edición"')[0].title,'Juego, edición');let calls=0;
 const source={name:'Fuente de prueba',url:'https://catalog.vendor.test/feed',format:'json',merchantHosts:['vendor.test'],queryParameter:'q'};
 const row={id:'one',title:'Juego base',platform:'ps',region:'MX',currency:'MXN',price:350,productType:'game',inStock:true,edition:'PS5 LATAM',url:'https://vendor.test/game'};
 const adapter=createPartnerFeeds({env:{RADAR_PARTNER_FEEDS_JSON:JSON.stringify([source])},resolve:async()=>[{address:'93.184.216.34'}],fetchImpl:async url=>{calls++;assert.equal(new URL(url).searchParams.get('q'),'Juego');return Response.json([row,{...row,id:'wrong',region:'US'},{...row,id:'account',title:'Juego Account'},{...row,id:'blank',price:''},{...row,id:'badlink',url:'javascript:alert(1)'}]);}});
 const results=await Promise.all(Array.from({length:5},()=>adapter.search('ps','MX','Juego')));assert.equal(calls,1);assert(results.every(r=>r.items.length===1));await adapter.search('ps','MX','Juego');assert.equal(calls,1);
 const blocked=createPartnerFeeds({env:{RADAR_PARTNER_FEEDS_JSON:JSON.stringify([source])},resolve:async()=>[{address:'127.0.0.1'}],fetchImpl:async()=>{throw Error('No debe conectar');}});assert.equal((await blocked.search('ps','MX','Juego')).sources[0].status,'unavailable');
});
test('Las fichas se resuelven por ID tras reiniciar, conservan el precio real y generan canonical y Product sin inyección',async()=>{
 let calls=0;const pages=createProductPages({compare:async(platform,region,title,id,store)=>{calls++;return {offers:[{...game,id,store}],editions:[]};},pcSearch:async()=>({items:[]}),cheapshark:async()=>({})});
 const link=productPagePath(game,'ps','MX');const data=await pages.load(link);assert.equal(data.selected.price,400);await pages.load(link);assert.equal(calls,1);assert.equal(data.path,link);const html=renderProduct(data);assert(html.includes('rel="canonical"'));assert(html.includes('application/ld+json'));assert(html.includes('"priceCurrency":"MXN"'));assert(!html.includes('adsbygoogle.js'));
 assert.equal(await pages.load('/juego/ps/mx/playstation/%2fsecret/juego'),null);const dangerous=renderProduct({...data,selected:{...game,title:'</script><img onerror=alert(1)>'}});assert(!dangerous.includes('</script><img onerror'));assert(pages.paths().includes(link));
 const raw=createProductPages({compare:async()=>null,pcSearch:async()=>({items:[]}),cheapshark:async()=>({info:{title:'Juego PC'},deals:[{storeID:'7',price:'5',dealID:'deal'}]}),observe:async(offers,region,source)=>{assert.equal(region,'MX');assert.equal(source,'cheapshark');return offers.map(q=>({...q,history:{days:1,points:[]}}));}});const pc=await raw.load(productPagePath({gameID:'123',storeID:'7',title:'Juego PC'},'pc','MX'));assert.equal(pc.selected.currency,'USD');assert.equal(pc.selected.store,'GOG');assert.equal(pc.reference,false);assert.equal(pc.selected.history.days,1);
});
function memoryStore(){const data=new Map();return {ready:true,data,async read(uid){return data.has(uid)?structuredClone(data.get(uid)):null;},async mutate(uid,fn){const result=await fn(await this.read(uid));if(result!==undefined)data.set(uid,structuredClone(result));return result;},async list(){return {users:[...data.values()].map(value=>structuredClone(value)),next:''};}};}
test('Avisos requieren cuenta verificada y consentimiento; comparan la oferta exacta y cancelan sin envíos repetidos',async()=>{
 const store=memoryStore(),sent=[];let time=now,price=300;
 const env={PRICE_ALERTS_ENABLED:'1',RESEND_API_KEY:'fake-test-key',PRICE_ALERT_FROM:'avisos@example.test',PRICE_ALERT_UNSUBSCRIBE_SECRET:'u'.repeat(40),FIREBASE_API_KEY:'fake-firebase-key'};
 const service=createPriceAlerts({env,store,now:()=>time,resolveQuote:async p=>({...game,id:p.id,store:p.store,price}),fetchImpl:async(url,options)=>{if(url.includes('accounts:lookup'))return Response.json({users:[{localId:'user-one',email:'verified@example.test',emailVerified:true}]});if(url==='https://api.resend.com/emails'){sent.push({body:JSON.parse(options.body),key:options.headers['Idempotency-Key']});return Response.json({id:'sent'});}throw Error('Destino inesperado');}});
 assert.equal(service.ready,true);const user=await service.identify('Bearer '+'t'.repeat(120));const product={platform:'ps',region:'MX',id:'base',title:'Juego base',store:game.store,currency:'MXN'};
 await assert.rejects(service.manage(user,{action:'save',product,target:350,consent:false}));await assert.rejects(service.identify('Bearer nope'));
 const list=await service.manage(user,{action:'save',product,target:350,consent:true,email:'attacker@example.test'});assert.equal(list.length,1);await service.run();assert.equal(sent.length,1);assert.deepEqual(sent[0].body.to,['verified@example.test']);assert(!sent[0].body.text.includes('attacker@example.test'));await service.run();assert.equal(sent.length,1);
 time+=25*3600000;await service.run();assert.equal(sent.length,1);time+=7*3600000;price=250;await service.run();assert.equal(sent.length,2);
 const token=new URL(sent[0].body.text.match(/Cancelar todos mis avisos: (.+)/)[1]).searchParams.get('token');assert.equal(await service.unsubscribe(token+'tampered'),false);assert.equal(await service.unsubscribe(token),true);assert.equal((await service.list(user)).length,0);time+=25*3600000;await service.run();assert.equal(sent.length,2);
 const off=createPriceAlerts({env:{},store,resolveQuote:async()=>null});assert.equal(off.ready,false);
});
