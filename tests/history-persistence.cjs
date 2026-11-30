const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {generateKeyPairSync}=require('node:crypto');
const {createHistory}=require('../price-history.cjs');
const {createFirestoreHistory,mergeHistory}=require('../history-firestore.cjs');
const {encodeHistory,decodeHistory}=require('../history-codec.cjs');

test('El formato compacto conserva todos los días, precios, ofertas y datos anteriores',()=>{
 const sample={checkedAt:Date.now(),price:49.9,offer:{id:'game',store:'Steam',currency:'MXN'},points:Array.from({length:90},(_,i)=>{
  const price=i%2?49.9:99.9;
  return {date:new Date(Date.UTC(2026,8,2)+i*86400000).toISOString().slice(0,10),min:price,max:i%3?price:109.9,last:i%3?price:79.9,onSale:i%2===1,regular:199.9};
 })};
 assert.deepEqual(decodeHistory(encodeHistory(sample)),sample);
 assert.deepEqual(decodeHistory(JSON.stringify(sample)),sample);
 assert(Buffer.byteLength(encodeHistory(sample))<Buffer.byteLength(JSON.stringify(sample))*.55);
});

test('Reconsultar el mismo precio no escribe de nuevo; las revisiones automáticas no renuevan el interés',async()=>{
 const file=path.join(__dirname,'../test-results/history-writes-'+Date.now()+'.json');
 let writes=0;
 const remote={readMany:async keys=>new Map(keys.map(key=>[key,null])),writeMany:async entries=>{writes++;return entries;}};
 const time=Date.UTC(2026,10,25,18),q={id:'same',store:'Steam',kind:'official',currency:'MXN',title:'Juego',price:20,regular:40};
 const record=createHistory(file,{remote});
 try{
  await record('pc|MX',[q],time);
  await record('pc|MX',[q],time+10000);assert.equal(writes,1);
  await record('pc|MX',[q],time+86400000,{background:true});
  const stored=Object.values(JSON.parse(await fs.readFile(file,'utf8')))[0];
  assert.equal(stored.accessedAt,time+10000);assert.equal(writes,2);assert.equal(stored.points.length,2);
  await record('pc|MX',[q],time+86400000+10000);
  assert.equal(writes,3); // One daily activity update keeps a genuinely consulted series active.
  await record('pc|MX',[q],time+86400000+20000);assert.equal(writes,3);
 }finally{await fs.unlink(file).catch(()=>{});}
});

test('El Radar conserva el calendario anterior y evita repeticiones durante diecinueve días',()=>{
 const schedule=require('../assets/js/radar-mexico-rotation.js');
 const {radarPicksAt}=require('../assets/js/radar-calendar.js');
 assert.equal(radarPicksAt(schedule,Date.parse('2026-11-16')).pc.title,'Portal 2');
 for(const platform of Object.keys(schedule.original)){
  const picks=Array.from({length:19},(_,i)=>radarPicksAt(schedule,Date.parse('2026-11-30')+i*86400000)[platform]);
  assert.equal(new Set(picks.map(p=>p.product)).size,19,platform);
  assert(picks.every(p=>p.reason&&p.image&&p.url.startsWith('https://')));
 }
});

test('La ventana móvil conserva 90 días naturales y el estado de oferta por día',async()=>{
 const file=path.join(__dirname,'../test-results/history-window-'+Date.now()+'.json');
 const record=createHistory(file),day=86400000,start=Date.UTC(2026,6,1,18);
 const q={id:'rolling',store:'Steam',currency:'MXN',price:50,regular:100};
 try{
  for(const offset of [0,20,40,60,89,90,120])await record('pc|MX',[{...q,price:offset===120?100:50}],start+offset*day);
  const result=(await record('pc|MX',[{...q,price:100}],start+120*day))[0].history;
  assert.deepEqual(result.points.map(p=>p.date),[40,60,89,90,120].map(n=>new Date(start+n*day).toISOString().slice(0,10)));
  assert.equal(result.points[0].onSale,true);assert.equal(result.points.at(-1).onSale,false);
  assert.equal(result.points.at(-1).regular,100);
  const morning=start+121*day;
  await record('pc|MX',[q],morning);
  const evening=(await record('pc|MX',[{...q,price:100}],morning+3600000))[0].history.points.at(-1);
  assert.equal(evening.min,50);assert.equal(evening.last,100);assert.equal(evening.onSale,true);
 }finally{await fs.unlink(file).catch(()=>{});}
});

test('Unifica series antiguas por producto y conserva días al perder el archivo local',async()=>{
    const file=path.join(__dirname,'../test-results/history-cloud-'+Date.now()+'.json');
    const item={id:'game',title:'Juego',store:'PlayStation Store',price:200,currency:'MXN',kind:'official'};
    const firstDay=Date.UTC(2026,10,25,18),nextDay=firstDay+86400000;
    const oldKey=JSON.stringify(['ps|MX|otro titulo',item.store,item.id,item.currency]);
    await fs.writeFile(file,JSON.stringify({[oldKey]:{points:[{date:'2026-11-25',min:220,max:220,last:220}],checkedAt:firstDay,price:220}}));
    const database=new Map();
    const remote={readMany:async keys=>new Map(keys.map(key=>[key,database.get(key)])),
        writeMany:async entries=>{for(const[key,entry]of entries)database.set(key,structuredClone(mergeHistory(database.get(key),entry)));return database;},
        tracked:async()=>[...database.values()]};
    try {
        const record=createHistory(file,{remote,durable:false});
        const result=await record('ps|MX|nuevo texto',[item],nextDay);
        assert.equal(result[0].history.days,2);
        assert.equal(result[0].history.min,200);
        assert.equal(result[0].history.persistent,true);
        await fs.unlink(file);
        const afterRestart=createHistory(file,{remote,durable:false});
        const again=await afterRestart('ps|MX|tercer texto',[{...item,price:150}],nextDay+86400000);
        assert.equal(again[0].history.days,3);
        assert.equal(again[0].history.max,220);
        assert.equal(database.size,1);
    } finally {await fs.unlink(file).catch(()=>{});}
});

test('Firestore autentica en servidor y reintenta conflictos sin sobrescribir otra observación',async()=>{
    const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
    const account={project_id:'radarplay-test',client_email:'history@radarplay-test.iam.gserviceaccount.com',private_key:privateKey};
    const remoteEntry={points:[{date:'2026-11-25',min:100,max:120,last:100}],checkedAt:Date.UTC(2026,10,25,18),price:100};
    let commitCalls=0,tokenCalls=0,reads=0;
    const remote=createFirestoreHistory({env:{FIREBASE_HISTORY_SERVICE_ACCOUNT:JSON.stringify(account)},fetchImpl:async(input,options)=>{
        const url=new URL(input);
        if(url.hostname==='oauth2.googleapis.com') {
            tokenCalls++;
            assert.ok(options.body.get('assertion').split('.').length===3);
            return Response.json({access_token:'test-token',expires_in:3600});
        }
        assert.equal(options.headers.Authorization,'Bearer test-token');
        const body=JSON.parse(options.body);
        if(url.pathname.endsWith(':batchGet')){reads++;return Response.json(body.documents.map(name=>({found:{name,updateTime:'2026-11-25T18:00:00Z',fields:{data:{stringValue:JSON.stringify(remoteEntry)}}}})));}
        assert.ok(url.pathname.endsWith(':commit'));
        commitCalls++;
        assert.equal(body.writes[0].currentDocument.updateTime,'2026-11-25T18:00:00Z');
        const record=require('../history-codec.cjs').decodeHistory(body.writes[0].update.fields.data.stringValue);
        assert.equal(record.points.length,2);
        if(commitCalls===1)return new Response('',{status:409});
        return Response.json({writeResults:[]});
    }});
    const localEntry={points:[{date:'2026-11-26',min:90,max:90,last:90}],checkedAt:Date.UTC(2026,10,26,18),price:90};
    await remote.readMany(['sample']);
    const result=await remote.writeMany(new Map([['sample',localEntry]]));
    assert.equal(result.get('sample').points.length,2);
    assert.equal(commitCalls,2);
    assert.equal(tokenCalls,1);
    assert.equal(reads,2); // Initial read is reused; the conflict requires one fresh read.
    assert.equal(createFirestoreHistory({env:{}}),null);
});

test('El mantenimiento retira series sin interés aunque se hayan revisado; la verificación no elimina datos',async()=>{
 const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
 const account={project_id:'radarplay-test',client_email:'history@radarplay-test.iam.gserviceaccount.com',private_key:privateKey};
 const now=Date.now(),unused={checkedAt:now,accessedAt:now-91*86400000,points:[],offer:{id:'unused'}},active={checkedAt:now,accessedAt:now,points:[],offer:{id:'active'}};
 const document=(id,entry)=>({name:'projects/radarplay-test/databases/(default)/documents/radarPriceHistory/'+id,updateTime:'2026-11-30T18:00:00Z',fields:{data:{stringValue:encodeHistory(entry)}}});
 let deletes=0,queries=0;
 const remote=createFirestoreHistory({env:{FIREBASE_HISTORY_SERVICE_ACCOUNT:JSON.stringify(account)},fetchImpl:async(input,options)=>{
  if(new URL(input).hostname==='oauth2.googleapis.com')return Response.json({access_token:'fake',expires_in:3600});
  const body=JSON.parse(options.body);
  if(body.structuredQuery){queries++;assert.equal(body.structuredQuery.limit,36);return Response.json([{document:body.structuredQuery.where?document('unused',unused):document('active',active)}]);}
  assert.equal(body.writes.length,1);assert.match(body.writes[0].delete,/radarPriceHistory\/unused$/);assert(body.writes[0].currentDocument.updateTime);deletes++;return Response.json({});
 }});
 assert.equal((await remote.tracked())[0].offer.id,'active');assert.equal(deletes,1);assert.equal(queries,2);
 await remote.tracked({cleanup:false});assert.equal(deletes,1);assert.equal(queries,3);
});
