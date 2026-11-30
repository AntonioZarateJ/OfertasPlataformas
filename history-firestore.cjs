const {createHash, createSign} = require('node:crypto');
const fs = require('node:fs/promises');
const {trimHistory,historyCutoff}=require('./history-window.cjs');
const {encodeHistory,decodeHistory}=require('./history-codec.cjs');

function mergeHistory(a, b) {
    if (!a) return b;
    if (!b) return a;
    const newer = (a.checkedAt || 0) > (b.checkedAt || 0) ? a : b;
    const days = new Map();
    for (const entry of [a,b]) {
        for (const point of entry.points || []) {
            const old = days.get(point.date);
            days.set(point.date, old ? {...(entry===newer?point:old),date:point.date,min:Math.min(old.min,point.min),max:Math.max(old.max,point.max),
                last:entry === newer ? point.last : old.last} : {...point});
        }
    }
    return {...newer,accessedAt:Math.max(a.accessedAt||a.checkedAt||0,b.accessedAt||b.checkedAt||0),points:[...days.values()].sort((a,b)=>a.date.localeCompare(b.date)).slice(-90)};
}

function createFirestoreHistory({fetchImpl=fetch,env=process.env}={}) {
    if (!env.FIREBASE_HISTORY_SERVICE_ACCOUNT && !env.GOOGLE_APPLICATION_CREDENTIALS) return null;
    let credentials,token,pendingToken,pausedUntil=0;
    const versions=new Map();
    const docId = key => createHash('sha256').update(key).digest('hex');
    async function config() {
        credentials ||= JSON.parse(env.FIREBASE_HISTORY_SERVICE_ACCOUNT || await fs.readFile(env.GOOGLE_APPLICATION_CREDENTIALS,'utf8'));
        if (!/^[a-z][a-z0-9-]{4,62}$/.test(credentials.project_id || '') || !credentials.client_email?.endsWith('.gserviceaccount.com') || !credentials.private_key) throw Error('Configuración privada de historial incompleta');
        return credentials;
    }
    async function accessToken() {
        if (token?.expires > Date.now()) return token.value;
        if (!pendingToken) pendingToken = (async()=>{
            const account = await config();
            const now = Math.floor(Date.now()/1000);
            const encoded = value=>Buffer.from(JSON.stringify(value)).toString('base64url');
            const input = encoded({alg:'RS256',typ:'JWT'})+'.'+encoded({iss:account.client_email,
                scope:'https://www.googleapis.com/auth/datastore',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600});
            const signer=createSign('RSA-SHA256');
            signer.update(input);
            const assertion = input+'.'+signer.sign(account.private_key,'base64url');
            const response=await fetchImpl('https://oauth2.googleapis.com/token',{method:'POST',
                headers:{'Content-Type':'application/x-www-form-urlencoded'},
                body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion}),signal:AbortSignal.timeout(5000)});
            if (!response.ok) throw Error('No se pudo autenticar el historial');
            const result=await response.json();
            if(typeof result.access_token!=='string')throw Error('Token de historial inválido');
            token={value:result.access_token,expires:Date.now()+Math.max(60,Math.min(3600,result.expires_in||3600)-60)*1000};
            return token.value;
        })().finally(()=>{pendingToken=null;});
        return pendingToken;
    }
    async function request(suffix,options={}) {
        if (Date.now()<pausedUntil) throw Error('Historial remoto temporalmente indisponible');
        try {
            const account=await config();
            const response=await fetchImpl('https://firestore.googleapis.com/v1/projects/'+account.project_id+'/databases/(default)/documents'+suffix,
                {...options,headers:{'Content-Type':'application/json',Authorization:'Bearer '+await accessToken()},signal:AbortSignal.timeout(5000)});
            if (![200,404,409,412].includes(response.status)) throw Error('Historial remoto indisponible');
            return response;
        } catch(error) {pausedUntil=Date.now()+60000;throw error;}
    }
    function decode(document) {
        try {return decodeHistory(document.fields?.data?.stringValue || 'null');} catch {return null;}
    }
    async function readMany(keys) {
        if(!keys.length)return new Map();
        const account=await config();
        const prefix='projects/'+account.project_id+'/databases/(default)/documents/radarPriceHistory/';
        const names=new Map(keys.map(key=>[prefix+docId(key),key]));
        const response=await request(':batchGet',{method:'POST',body:JSON.stringify({documents:[...names.keys()]})});
        if(response.status!==200)throw Error('Lectura de historial incompleta');
        const rows=await response.json();
        const result=new Map();
        for(const row of rows) {
            const document=row.found;
            const name=document?.name||row.missing;
            if(names.has(name)){
                const value={entry:document?decode(document):null,updateTime:document?.updateTime,name,readAt:Date.now()};
                result.set(names.get(name),value);versions.set(names.get(name),value);
            }
        }
        if(result.size!==keys.length)throw Error('Lectura de historial incompleta');
        while(versions.size>3000)versions.delete(versions.keys().next().value);
        return result;
    }
    return {
        async readMany(keys) {return new Map([...await readMany(keys)].map(([key,value])=>[key,value.entry]));},
        async writeMany(entries) {
            for(let attempt=0;attempt<3;attempt++) {
                const keys=[...entries.keys()];
                const current=new Map(keys.filter(key=>Date.now()-(versions.get(key)?.readAt||0)<60000).map(key=>[key,versions.get(key)]));
                const missing=keys.filter(key=>!current.has(key));
                if(missing.length)for(const [key,value]of await readMany(missing))current.set(key,value);
                const merged=new Map([...entries].map(([key,entry])=>[key,trimHistory(mergeHistory(current.get(key).entry,entry))]));
                const writes=[...merged].map(([key,value])=>({
                    update:{name:current.get(key).name,fields:{data:{stringValue:encodeHistory(value)},checkedAt:{timestampValue:new Date(value.checkedAt).toISOString()},activeAt:{timestampValue:new Date(value.accessedAt||value.checkedAt).toISOString()}}},
                    currentDocument:current.get(key).updateTime?{updateTime:current.get(key).updateTime}:{exists:false}
                }));
                const response=await request(':commit',{method:'POST',body:JSON.stringify({writes})});
                if(response.status===200){
                    const result=await response.json();
                    keys.forEach((key,i)=>{
                        if(result.writeResults?.[i]?.updateTime)versions.set(key,{entry:merged.get(key),name:current.get(key).name,updateTime:result.writeResults[i].updateTime,readAt:Date.now()});
                        else versions.delete(key);
                    });
                    return merged;
                }
                keys.forEach(key=>versions.delete(key));
                if(![409,412].includes(response.status))throw Error('Escritura de historial incompleta');
            }
            throw Error('Escritura concurrente de historial pendiente');
        },
        async tracked({cleanup=true}={}) {
            const cutoff=historyCutoff();
            // Independent small cleanup: refreshing a price must not keep unused series forever.
            if(cleanup){
            const stale=await request(':runQuery',{method:'POST',body:JSON.stringify({structuredQuery:{
                from:[{collectionId:'radarPriceHistory'}],where:{fieldFilter:{field:{fieldPath:'activeAt'},op:'LESS_THAN',value:{timestampValue:cutoff+'T00:00:00Z'}}},limit:36
            }})});
            const inactive=(await stale.json()).filter(row=>row.document);
            if(inactive.length)await request(':commit',{method:'POST',body:JSON.stringify({writes:inactive.map(({document})=>({delete:document.name,currentDocument:{updateTime:document.updateTime}}))})});
            }
            const response=await request(':runQuery',{method:'POST',body:JSON.stringify({structuredQuery:{
                from:[{collectionId:'radarPriceHistory'}],orderBy:[{field:{fieldPath:'checkedAt'},direction:'ASCENDING'}],limit:36
            }})});
            const rows=await response.json();
            const expired=rows.filter(row=>{const entry=decode(row.document||{});return entry&&new Date(entry.accessedAt||entry.checkedAt).toISOString().slice(0,10)<cutoff;});
            if(cleanup&&expired.length)await request(':commit',{method:'POST',body:JSON.stringify({writes:expired.map(({document})=>({
                delete:document.name,currentDocument:{updateTime:document.updateTime}
            }))})});
            return rows.filter(row=>!expired.includes(row)).map(row=>decode(row.document||{})).filter(entry=>entry?.offer);
        }
    };
}

module.exports={createFirestoreHistory,mergeHistory};
