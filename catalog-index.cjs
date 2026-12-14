const {DatabaseSync}=require('node:sqlite');
const {mkdirSync}=require('node:fs');
const path=require('node:path');
const model=require('./assets/js/catalog-explorer-model.js');
const regions=['MX','US','ES','GB','BR','JP'],platforms=['pc','xbox','ps','switch'];
const currencies=['USD','MXN','EUR','GBP','BRL','JPY','ARS','COP','CLP'];
const url=value=>{try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u.href:'';}catch{return '';}};
function normalizeOffer(input,platform,region,job){
 const raw=Boolean(input.gameID),price=Number(raw?input.salePrice:input.price),currency=raw?'USD':input.currency;
 if(!input.title||typeof input.title!=='string'||input.title.length>500||!Number.isFinite(price)||price<0||price>1e8||!currencies.includes(currency))return null;
 const id=String(raw?input.gameID:input.id||'');if(!id||id.length>250)return null;
 const storeID=raw?String(input.storeID||''):platform==='pc'&&input.store==='Steam'?'1':platform==='pc'&&['Epic Games Store','Epic Games'].includes(input.store)?'25':String(input.store||job);if(!storeID||storeID.length>200)return null;
 const key=job+'|'+storeID+'|'+id,regular=Number(raw?input.normalPrice:input.regular),discount=Math.max(0,Math.min(100,Number(raw?input.savings:input.discount)||0));
 let item;
 if(raw){item={};for(const name of ['gameID','dealID','steamAppID','storeID','title','salePrice','normalPrice','savings','steamRatingPercent','steamRatingCount','metacriticScore','releaseDate','dealRating','variantType','productType','genres','requiresBaseGame'])if(input[name]!==undefined)item[name]=input[name];item.thumb=url(input.thumb);item.catalogKey=key;}
 else{item={};for(const name of ['id','title','store','price','regular','discount','currency','edition','productType','variantType','requiresBaseGame','kind','rating','ratingCount','seller','genres','activation','coupon','comparisonPrice','partner','sourcePrice','priceAsOf','priceProvider','priceValidUntil','priceSourceUrl','stale'])if(input[name]!==undefined)item[name]=input[name];item.url=url(input.url);item.image=url(input.image);item.imageAlternatives=(Array.isArray(input.imageAlternatives)?input.imageAlternatives:[]).slice(0,4).map(url).filter(Boolean);if(!item.url)return null;item.catalogKey=key;}
 item.priceCheckedAt=Date.now();if(JSON.stringify(item).length>14000)return null;
 return {key,item,title:model.key(item.title),store:storeID,source:raw?'official':input.kind==='external'?'external':'official',price,regular:Number.isFinite(regular)&&regular>=price?regular:null,currency,discount,type:model.kind(item),rating:model.rating(item),genres:model.genres(item).map(model.key)};
}
function createCatalogIndex({file=process.env.CATALOG_DB_PATH||path.join(__dirname,'.data','catalog.sqlite'),loadPage,jobsFor=platform=>platform==='pc'?['cheapshark','steam']:['official','external'],now=Date.now,spacing=2000,refreshMs=30*60000,maxPages=2000,maxOffers=100000,maxTotalOffers=500000,auto=true}={}){
 if(typeof loadPage!=='function')throw Error('Falta el proveedor del catálogo');
 let db,timer,working=false,closed=false,last=0,controller,lastDataset='',workingKey='';
 function database(){if(closed)throw Error('Base cerrada');if(db)return db;if(file!==':memory:')mkdirSync(path.dirname(file),{recursive:true});db=new DatabaseSync(file);db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000;
 CREATE TABLE IF NOT EXISTS catalog_sets(key TEXT PRIMARY KEY,platform TEXT,region TEXT,deals INTEGER,active INTEGER DEFAULT 0,building INTEGER DEFAULT 0,jobs TEXT DEFAULT '[]',started INTEGER DEFAULT 0,finished INTEGER DEFAULT 0,touched INTEGER DEFAULT 0,status TEXT DEFAULT 'new');
 CREATE TABLE IF NOT EXISTS catalog_offers(dataset TEXT,generation INTEGER,offer_key TEXT,title TEXT,store TEXT,source TEXT,price REAL,currency TEXT,discount REAL,type TEXT,rating REAL,genres TEXT,payload TEXT,PRIMARY KEY(dataset,generation,offer_key));
 CREATE INDEX IF NOT EXISTS catalog_lookup ON catalog_offers(dataset,generation,price);
 CREATE TABLE IF NOT EXISTS catalog_rates(id INTEGER PRIMARY KEY,rates TEXT,checked INTEGER);
 `);if(!db.prepare('PRAGMA table_info(catalog_sets)').all().some(c=>c.name==='search'))db.exec("ALTER TABLE catalog_sets ADD COLUMN search TEXT NOT NULL DEFAULT ''");return db;}
 const keyOf=(p,r,d)=>[p,r,d?1:0].join('|');
 function get(key){return database().prepare('SELECT * FROM catalog_sets WHERE key=?').get(key);}
 function startSet(platform,region,deals,query=''){
  if(!platforms.includes(platform)||!regions.includes(region))throw new TypeError('Ámbito inválido');
  if(typeof query!=='string'||query.length>150)throw new TypeError('Búsqueda inválida');const search=model.key(query),key=keyOf(platform,region,deals)+(search?'|search:'+search:''),d=database();
  if(search&&!get(key)){const old=d.prepare("SELECT key FROM catalog_sets WHERE search<>'' AND key<>? ORDER BY touched DESC LIMIT -1 OFFSET 63").all(workingKey);for(const row of old){d.prepare('DELETE FROM catalog_offers WHERE dataset=?').run(row.key);d.prepare('DELETE FROM catalog_sets WHERE key=?').run(row.key);}}
  d.prepare('INSERT OR IGNORE INTO catalog_sets(key,platform,region,deals,touched,search) VALUES(?,?,?,?,?,?)').run(key,platform,region,deals?1:0,now(),search);let set=get(key);
  if(now()-set.touched>60000)d.prepare('UPDATE catalog_sets SET touched=? WHERE key=?').run(now(),key);
  const requiredJobs=jobsFor(platform);const configuredJobs=JSON.parse(set.jobs).map(j=>j.name);const changed=requiredJobs.some(name=>!configuredJobs.includes(name));
  if(set.building&&changed){const jobs=JSON.parse(set.jobs);for(const name of requiredJobs)if(!jobs.some(j=>j.name===name))jobs.push({name,cursor:null,done:false,pages:0,retry:0,failures:0,count:0,limited:false});d.prepare("UPDATE catalog_sets SET jobs=? WHERE key=?").run(JSON.stringify(jobs),key);set=get(key);}
  if(!set.building&&(!set.active||changed||now()-set.finished>=refreshMs)){
   const generation=Math.max(set.active+1,now());const jobs=jobsFor(platform).map(name=>({name,cursor:null,done:false,pages:0,retry:0,failures:0,count:0,limited:false}));
   d.prepare("UPDATE catalog_sets SET building=?,jobs=?,started=?,status='syncing' WHERE key=?").run(generation,JSON.stringify(jobs),now(),key);set=get(key);
   if(search&&!set.active){for(const fullKey of [keyOf(platform,region,true),keyOf(platform,region,false)]){const full=get(fullKey);if(full)d.prepare('INSERT OR IGNORE INTO catalog_offers SELECT ?,?,offer_key,title,store,source,price,currency,discount,type,rating,genres,payload FROM catalog_offers WHERE dataset=? AND generation=? AND instr(title,?)>0'+(deals?' AND discount>0':'')+' LIMIT 4000').run(key,generation,fullKey,full.active||full.building,search);}}
  }
  schedule();return set;
 }
 function schedule(delay=0){if(!auto||closed||working)return;if(timer){if(delay!==0)return;clearTimeout(timer);timer=null;}timer=setTimeout(()=>{timer=null;void step();},delay);timer.unref?.();}
 async function step(){
  if(closed||working)return;working=true;let again=60000;
  try{
   const d=database(),sets=d.prepare('SELECT * FROM catalog_sets WHERE building>0 AND touched>? ORDER BY started,key').all(now()-3600000);
   let chosen,job,jobs;const offset=(sets.findIndex(s=>s.key===lastDataset)+1)%Math.max(sets.length,1);const ordered=[...sets.slice(offset),...sets.slice(0,offset)].sort((a,b)=>Number(Boolean(b.search)&&JSON.parse(b.jobs).some(j=>!j.pages&&!j.done&&!j.limited&&j.retry<=now()))-Number(Boolean(a.search)&&JSON.parse(a.jobs).some(j=>!j.pages&&!j.done&&!j.limited&&j.retry<=now())));
   for(const set of ordered){const list=JSON.parse(set.jobs);const next=[...list].sort((a,b)=>a.pages-b.pages).find(j=>!j.done&&!j.limited&&j.retry<=now());if(next){chosen=set;job=next;jobs=list;break;}}
   if(!chosen){const ready=d.prepare('SELECT platform,region,deals,search FROM catalog_sets WHERE building=0 AND touched>? AND finished<? LIMIT 1').get(now()-3600000,now()-refreshMs);if(ready)startSet(ready.platform,ready.region,Boolean(ready.deals),ready.search);return;}
   const wait=Math.max(0,last+spacing-now());if(wait){again=wait;return;}
   controller=new AbortController();last=now();lastDataset=chosen.key;workingKey=chosen.key;
   try{
    const result=await loadPage({platform:chosen.platform,region:chosen.region,deals:Boolean(chosen.deals),job:job.name,cursor:job.cursor,signal:controller.signal,q:chosen.search});
    if(closed)return;if(!Array.isArray(result.items))throw Error('Página inválida');
    const rows=result.items.map(q=>normalizeOffer(q,chosen.platform,chosen.region,job.name)).filter(Boolean).filter(q=>(!chosen.deals||q.discount>0)&&(!chosen.search||q.title.includes(chosen.search)));
    const next=result.next??null;if(next!==null&&JSON.stringify(next)===JSON.stringify(job.cursor))throw Error('La fuente repitió el cursor');
    job.unverified=(job.unverified||0)+(Number(result.unverified)||0);job.checkedAt=now();job.pages++;job.count+=rows.length;job.cursor=next;job.failures=0;job.retry=0;job.done=next===null&&!result.limited;job.limited=Boolean(result.limited)||job.pages>=Math.min(maxPages,chosen.search?50:maxPages)&&next!==null;
    const insert=d.prepare('INSERT INTO catalog_offers VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(dataset,generation,offer_key) DO UPDATE SET title=excluded.title,store=excluded.store,source=excluded.source,price=excluded.price,currency=excluded.currency,discount=excluded.discount,type=excluded.type,rating=excluded.rating,genres=excluded.genres,payload=excluded.payload');
    d.exec('BEGIN IMMEDIATE');try{
     if(chosen.search&&job.pages===1)d.prepare('DELETE FROM catalog_offers WHERE dataset=? AND generation=? AND substr(offer_key,1,?)=?').run(chosen.key,chosen.building,job.name.length+1,job.name+'|');
     const count=d.prepare('SELECT count(*) n FROM catalog_offers WHERE dataset=? AND generation=?').get(chosen.key,chosen.building).n;
     if(count+rows.length>Math.min(maxOffers,chosen.search?5000:maxOffers)||d.prepare('SELECT count(*) n FROM catalog_offers').get().n+rows.length>maxTotalOffers)job.limited=true;else for(const row of rows)insert.run(chosen.key,chosen.building,row.key,row.title,row.store,row.source,row.price,row.currency,row.discount,row.type,row.rating,JSON.stringify(row.genres),JSON.stringify(row.item));
     d.prepare('UPDATE catalog_sets SET jobs=?,status=? WHERE key=?').run(JSON.stringify(jobs),jobs.some(j=>j.limited)?'partial':'syncing',chosen.key);
     if(jobs.every(j=>j.done||j.limited)){
      d.prepare("UPDATE catalog_sets SET active=building,building=0,finished=?,status='ready' WHERE key=?").run(now(),chosen.key);
      if(jobs.some(j=>j.limited))d.prepare("UPDATE catalog_sets SET status='partial' WHERE key=?").run(chosen.key);
      d.prepare('DELETE FROM catalog_offers WHERE dataset=? AND generation<>?').run(chosen.key,chosen.building);
     }
     d.exec('COMMIT');
    }catch(error){d.exec('ROLLBACK');throw error;}
   }catch(error){
    if(closed)return;job.failures++;const delay=Math.max(1000,Number(error.retryAfterMs)||Math.min(15*60000,30000*2**Math.min(job.failures-1,5)));job.retry=now()+delay;
    d.prepare("UPDATE catalog_sets SET jobs=?,status='partial' WHERE key=?").run(JSON.stringify(jobs),chosen.key);
   }
   again=spacing;
  }finally{working=false;workingKey='';controller=null;if(!closed)schedule(again);}
 }
 function query({platform,region,deals=true,page=1,size=100,q='',source='all',store='all',type='all',genre='all',rating=0,min=null,max=null,discountMin=0,discountMax=100,sort='relevance',currency='USD',rates={USD:1}}){
  if(!Number.isFinite(discountMin)||!Number.isFinite(discountMax)||!Number.isInteger(page)||page<1||!Number.isInteger(size)||size<1||size>100||!currencies.includes(currency)||!['all','official','external'].includes(source)||!['all','base','edition','bundle','addon','unknown'].includes(type)||!['relevance','priceAsc','priceDesc','discountAsc','discountDesc','rating','release','metacritic'].includes(sort)||!Number.isFinite(rating)||rating<0||rating>100||[min,max].some(n=>n!==null&&(!Number.isFinite(n)||n<0))||min!==null&&max!==null&&min>max||discountMin<0||discountMax>100||discountMin>discountMax)throw new TypeError('Filtros inválidos');
  const set=startSet(platform,region,deals,q),generation=set.building||set.active,d=database(),jobs=JSON.parse(set.jobs);
  const completed=jobs.filter(j=>j.done).map(j=>j.name+'|');
  const overlay=set.active&&set.building?`SELECT * FROM catalog_offers WHERE dataset=? AND generation=? UNION ALL SELECT old.* FROM catalog_offers old WHERE old.dataset=? AND old.generation=? AND NOT EXISTS(SELECT 1 FROM catalog_offers fresh WHERE fresh.dataset=old.dataset AND fresh.generation=? AND fresh.offer_key=old.offer_key)${completed.map(()=>" AND substr(old.offer_key,1,?)<>?").join('')}`:'SELECT * FROM catalog_offers WHERE dataset=? AND generation=?';
  const overlayArgs=set.active&&set.building?[set.key,set.building,set.key,set.active,set.building,...completed.flatMap(prefix=>[prefix.length,prefix])]:[set.key,generation];
  const saved=d.prepare('SELECT rates FROM catalog_rates WHERE id=1').get();if(saved)rates={...JSON.parse(saved.rates),...rates};
  const clean={USD:1};for(const [c,r]of Object.entries(rates))if(currencies.includes(c)&&Number.isFinite(r)&&r>0)clean[c]=r;
  const where=['1=1'],args=[];if(platform==='pc')where.push("offer_key NOT LIKE 'cheapshark|1|%' AND offer_key NOT LIKE 'cheapshark|25|%'");
  const add=(sql,value)=>{where.push(sql);args.push(value);};
  add("(json_extract(payload,'$.priceValidUntil') IS NULL OR json_extract(payload,'$.priceValidUntil')>?)",now());
  if(q)add('instr(title,?)>0',model.key(q));if(source!=='all')add('source=?',source);if(store!=='all')add('store=?',String(store));
  if(type!=='all')add(platform==='pc'&&type==='base'?"type IN (?, 'unknown')":'type=?',type);
  if(genre!=='all')add('EXISTS(SELECT 1 FROM json_each(genres) WHERE value=?)',model.key(genre));if(rating>0)add('rating>=?',rating);
  add('discount>=?',discountMin);add('discount<=?',discountMax);
  const amount='CASE WHEN currency=? THEN price ELSE price*? / json_extract(?,\'$.\'||currency) END';
  const amountArgs=[currency,clean[currency]??null,JSON.stringify(clean)];
  const money=[];if(min!==null)money.push('amount>=?');if(max!==null)money.push('amount<=?');const moneyArgs=[...(min!==null?[min]:[]),...(max!==null?[max]:[])];
  const base=`WITH available AS(${overlay}),filtered AS(SELECT *,${amount} amount FROM available WHERE ${where.join(' AND ')}) SELECT * FROM filtered${money.length?' WHERE '+money.join(' AND '):''}`;
  const params=[...overlayArgs,...amountArgs,...args,...moneyArgs],total=d.prepare('SELECT count(*) n FROM ('+base+')').get(...params).n,pages=Math.max(1,Math.ceil(total/size)),current=Math.min(page,pages);
  const orders={priceAsc:'amount ASC NULLS LAST',priceDesc:'amount DESC NULLS LAST',discountAsc:'discount ASC',discountDesc:'discount DESC',rating:'rating DESC NULLS LAST',relevance:'discount DESC,price ASC',release:"CAST(json_extract(payload,'$.releaseDate') AS REAL) DESC",metacritic:"CAST(json_extract(payload,'$.metacriticScore') AS REAL) DESC"};
  const items=d.prepare(base+' ORDER BY '+orders[sort]+',offer_key LIMIT ? OFFSET ?').all(...params,size,(current-1)*size).map(row=>({...JSON.parse(row.payload),catalogAmount:row.amount,catalogCurrency:currency,refreshPending:!!set.building&&row.generation===set.active}));
  const facets=d.prepare('WITH available AS('+overlay+') SELECT type,count(*) n FROM available GROUP BY type').all(...overlayArgs);
  const status={state:jobs.some(j=>j.retry>now()||j.limited||j.unverified)?'partial':set.status,complete:Boolean(set.active)&&!jobs.some(j=>j.limited||j.unverified),refreshing:Boolean(set.building),updatedAt:Math.max(set.finished,...jobs.map(j=>j.checkedAt||0))||null,snapshotAt:set.finished||null,startedAt:set.started,scanned:jobs.reduce((n,j)=>n+j.pages,0),sources:jobs.map(j=>({name:j.name,complete:j.done,limited:j.limited,retryAt:j.retry||null,updatedAt:j.checkedAt||null,unverified:j.unverified||0})),stored:d.prepare('WITH available AS('+overlay+') SELECT count(*) n FROM available'+(platform==='pc'?" WHERE offer_key NOT LIKE 'cheapshark|1|%' AND offer_key NOT LIKE 'cheapshark|25|%'":'')).get(...overlayArgs).n};
  const genres=d.prepare('WITH available AS('+overlay+') SELECT DISTINCT value FROM available,json_each(genres) LIMIT 60').all(...overlayArgs).map(row=>row.value);
  const hasRatings=Boolean(d.prepare('WITH available AS('+overlay+') SELECT 1 FROM available WHERE rating IS NOT NULL LIMIT 1').get(...overlayArgs));
  const currencyReady=d.prepare('WITH available AS('+overlay+') SELECT DISTINCT currency FROM available').all(...overlayArgs).every(row=>row.currency===currency||clean[currency]&&clean[row.currency]);
  return {indexed:true,currencyReady:Boolean(currencyReady),rates:clean,platform,region,deals,items,total,page:current,pages,pageSize:size,currency,status,facets:{types:Object.fromEntries(facets.map(f=>[f.type,f.n])),genres,hasRatings},version:[generation,status.stored,status.scanned,set.status].join(':')};
 }
 function saveRates(rates){database().prepare('INSERT INTO catalog_rates VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET rates=excluded.rates,checked=excluded.checked').run(JSON.stringify(rates),now());}
 function seedSearch({platform,region,deals=false,q,items}){
  if(!q||!Array.isArray(items))return;const set=startSet(platform,region,deals,q);if(set.active||JSON.parse(set.jobs).some(j=>j.pages))return;
  const d=database(),insert=d.prepare('INSERT OR IGNORE INTO catalog_offers VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)');
  d.exec('BEGIN IMMEDIATE');try{for(const item of items.slice(0,100)){const row=normalizeOffer(item,platform,region,item.kind==='external'?'external':'official');if(row&&row.title.includes(set.search)&&(!deals||row.discount>0))insert.run(set.key,set.building,row.key,row.title,row.store,row.source,row.price,row.currency,row.discount,row.type,row.rating,JSON.stringify(row.genres),JSON.stringify(row.item));}d.exec('COMMIT');}catch(error){d.exec('ROLLBACK');throw error;}
 }
 function close(){closed=true;clearTimeout(timer);controller?.abort();if(db){db.close();db=null;}}
 return {query,step,close,saveRates,seedSearch,resume:()=>{database();schedule();},status:(p,r,deals=true)=>get(keyOf(p,r,deals)),startSet};
}
module.exports={createCatalogIndex,normalizeOffer};
