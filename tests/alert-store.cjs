const {test}=require('node:test'),assert=require('node:assert/strict');
const {generateKeyPairSync}=require('node:crypto');
const {createAlertStore}=require('../alert-store.cjs');
test('Firestore de avisos reutiliza OAuth y conserva cambios concurrentes con una precondición de versión',async()=>{
 const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});let version=1,reads=0,commits=0,tokens=0;
 const account={project_id:'radar-test',client_email:'test@radar-test.iam.gserviceaccount.com',private_key:privateKey.export({type:'pkcs8',format:'pem'})};
 let value={uid:'owner',email:'owner@example.test',alerts:[{id:'existing'}]};
 const service=createAlertStore({env:{FIREBASE_HISTORY_SERVICE_ACCOUNT:JSON.stringify(account)},fetchImpl:async(url,options)=>{
  if(url==='https://oauth2.googleapis.com/token'){tokens++;assert.match(String(options.body),/jwt-bearer/);return Response.json({access_token:'mock-oauth-token'});}
  assert.match(url,/^https:\/\/firestore.googleapis.com\/v1\/projects\/radar-test\/databases\/\(default\)\/documents/);assert.equal(options.headers.Authorization,'Bearer mock-oauth-token');
  if(url.endsWith(':commit')){commits++;const write=JSON.parse(options.body).writes[0];assert.deepEqual(write.currentDocument,{updateTime:'version-'+(commits===1?1:2)});if(commits===1){value.alerts.push({id:'concurrent'});version=2;return Response.json({error:'version conflict'},{status:412});}value=JSON.parse(write.update.fields.data.stringValue);version++;return Response.json({});}
  reads++;return Response.json({fields:{data:{stringValue:JSON.stringify(value)}},updateTime:'version-'+version});
 }});
 const result=await service.mutate('owner',old=>({...old,alerts:[...old.alerts,{id:'new'}]}));assert.deepEqual(result.alerts.map(a=>a.id),['existing','concurrent','new']);assert.equal(commits,2);assert.equal(reads,2);assert.equal(tokens,1);assert(!JSON.stringify(value).includes('private_key'));
});
