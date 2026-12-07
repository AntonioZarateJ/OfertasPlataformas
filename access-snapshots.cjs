const {DatabaseSync}=require('node:sqlite');
const path=require('node:path');
const {mkdirSync}=require('node:fs');
function createAccessSnapshots({file=process.env.CATALOG_DB_PATH||path.join(__dirname,'.data','catalog.sqlite')}={}){
 let db,closed=false;
 function database(){if(closed)throw Error('Base cerrada');if(db)return db;if(file!==':memory:')mkdirSync(path.dirname(file),{recursive:true});db=new DatabaseSync(file);db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS access_snapshots (key TEXT PRIMARY KEY,payload TEXT NOT NULL,checked INTEGER NOT NULL);');return db;}
 return {read(platform,region){try{const row=database().prepare('SELECT payload FROM access_snapshots WHERE key=?').get(platform+'|'+region);if(!row)return null;const data=JSON.parse(row.payload);return data.platform===platform&&data.region===region&&Array.isArray(data.items)&&Array.isArray(data.sources)&&Number.isFinite(data.checkedAt)?data:null;}catch{return null;}},write(data){const payload=JSON.stringify(data);if(Buffer.byteLength(payload)>3*1024*1024)return;try{const d=database();d.prepare('INSERT INTO access_snapshots(key,payload,checked) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET payload=excluded.payload,checked=excluded.checked').run(data.platform+'|'+data.region,payload,data.checkedAt);d.exec('DELETE FROM access_snapshots WHERE key NOT IN (SELECT key FROM access_snapshots ORDER BY checked DESC LIMIT 24)');}catch{}},close(){closed=true;if(db)db.close();db=null;}};
}
module.exports={createAccessSnapshots};
