(function(root){
 const prefix='radarplay.access.',maxAge=6*3600000,maxSize=1600000;
 function get(platform,region){try{const data=JSON.parse(sessionStorage.getItem(prefix+platform+'.'+region)||'null');return data?.platform===platform&&data.region===region&&Array.isArray(data.items)&&Number.isFinite(data.checkedAt)&&Date.now()-data.checkedAt<maxAge?data:null;}catch{return null;}}
 function set(data){try{if(!data?.items?.length)return;const value=JSON.stringify(data);if(value.length>maxSize)return;for(const key of Object.keys(sessionStorage).filter(k=>k.startsWith(prefix)))if(key!==prefix+data.platform+'.'+data.region)sessionStorage.removeItem(key);sessionStorage.setItem(prefix+data.platform+'.'+data.region,value);}catch{}}
 const pending=new Map();function prefetch(platform,region){const key=platform+'|'+region;if(get(platform,region)||pending.has(key)||pending.size>=2)return pending.get(key);const work=fetch('/api/access-catalog?'+new URLSearchParams({platform,region}),{signal:AbortSignal.timeout(35000)}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(data=>{if(data.platform===platform&&data.region===region)set(data);}).catch(()=>{}).finally(()=>pending.delete(key));pending.set(key,work);return work;}
 root.accessCache={get,set,prefetch};
})(globalThis);
