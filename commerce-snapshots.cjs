const {DatabaseSync}=require('node:sqlite');
const {mkdirSync}=require('node:fs');
const path=require('node:path');
function createCommerceSnapshots({file=process.env.CATALOG_DB_PATH||path.join(__dirname,'.data','catalog.sqlite')}={}){
 let db;
 function database(){if(db)return db;if(file!==':memory:')mkdirSync(path.dirname(file),{recursive:true});db=new DatabaseSync(file);db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS commerce_snapshots(key TEXT PRIMARY KEY,payload TEXT NOT NULL);');return db;}
 return {read(key){try{return JSON.parse(database().prepare('SELECT payload FROM commerce_snapshots WHERE key=?').get(key)?.payload||'null');}catch{return null;}},write(key,data){const payload=JSON.stringify(data);if(Buffer.byteLength(payload)>24*1024*1024)throw Error('Consulta demasiado grande');database().prepare('INSERT INTO commerce_snapshots(key,payload) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET payload=excluded.payload').run(key,payload);},close(){db?.close();db=null;}};
}
module.exports={createCommerceSnapshots};
