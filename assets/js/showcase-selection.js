(function(root){
 const titleKey=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f™®]/g,'').toLowerCase().replace(/\bstandard edition\b/g,'').replace(/[^a-z0-9]/g,'');
 function select(items,{activity=[],limit=5}={}){
  const ranks=new Map(activity.map(q=>[String(q.id),q]));
  const candidates=items.flatMap((q,i)=>{if(!q?.title||q.requiresBaseGame||q.productType==='addon'||['addon','bundle','edition'].includes(q.variantType)||q.gameID&&/\b(deluxe|ultimate|premium|edition|edici[oó]n)\b/i.test(q.title.replace(/standard edition/i,''))||/\b(dlc|soundtrack|season pass|upgrade|account|cuenta|bundle)\b/i.test(q.title))return [];
   const rawPrice=q.gameID?Number(q.salePrice):q.price,regular=q.gameID?Number(q.normalPrice):q.regular;if(!Number.isFinite(rawPrice)||rawPrice<0)return [];
   const rank=ranks.get(String(q.steamAppID||q.store==='Steam'&&q.id||'')),count=Number(q.steamRatingCount||q.ratingCount||0),rating=q.gameID?Number(q.steamRatingPercent):Number(q.rating)*20;
   const discovery=q.discovery||(rank?{kind:'players',count:rank.players,rank:rank.rank,source:'Steam Charts',checkedAt:rank.checkedAt}:count>=100&&rating>=70?{kind:'reviews',count,source:q.gameID?'Steam':q.store}:null);
   const discount=regular>rawPrice?Math.min(80,100*(1-rawPrice/regular)):0;
   const score=(discovery?.kind==='players'?120+Math.log10(1+discovery.count)*9:discovery?.kind==='editorial'?115+(discovery.priority===1?12:6):discovery?.kind==='reviews'?55+Math.log10(1+discovery.count)*10:discovery?.kind==='store'?15:0)+discount*(discovery?.kind==='players'||discovery?.kind==='editorial'?0.2:0.12)-(rawPrice===0?40:0);
   return [{q:{...q,discovery},score,price:rawPrice,index:i}];
  }).sort((a,b)=>b.score-a.score||a.price-b.price||a.index-b.index);
  const out=[],seen=new Set();let free=0;for(const row of candidates){const key=titleKey(row.q.title);if(seen.has(key)||row.price===0&&free>=1)continue;seen.add(key);if(row.price===0)free++;out.push(row.q);if(out.length>=limit)break;}return out;
 }
 function art(q,width=1200){
  const values=[],valid=v=>{try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password?u:null;}catch{return null;}};
  const push=value=>{const u=valid(value);if(!u)return;if(u.hostname==='store-images.s-microsoft.com'){u.searchParams.set('w',String(width));u.searchParams.set('h',String(Math.round(width*.56)));u.searchParams.set('q','90');}if(u.hostname==='image.api.playstation.com'){u.searchParams.set('w',String(width));u.searchParams.set('quality','90');}if(u.hostname==='assets.nintendo.com'&&u.pathname.includes('/image/upload/'))u.pathname=u.pathname.replace(/\/image\/upload\/(?:(?:c_|w_|h_|q_|f_)[^/]+\/)?/,'/image/upload/c_fit,w_'+width+',q_auto:good,f_auto/');values.push(u.href);};
  const smallHero=q.heroImage&&(q.heroImage===q.image||/\/(?:header|capsule_\d+x\d+)\.(?:jpg|png)(?:[?#]|$)/i.test(q.heroImage));
  if(width>400&&!smallHero)push(q.heroImage);
  const steamImage=[q.image,q.thumb].map(valid).find(u=>u?.hostname.endsWith('.steamstatic.com')&&/\/steam\/apps\/\d+\//.test(u.pathname));
  const id=String(q.steamAppID||(!q.gameID&&q.store==='Steam'?q.id:'')||steamImage?.pathname.match(/\/steam\/apps\/(\d+)\//)?.[1]||'');
  if(width>400&&/^\d{1,10}$/.test(id)&&!['edition','bundle','addon'].includes(q.variantType)&&!q.requiresBaseGame){push('https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/'+id+'/library_hero.jpg');push('https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/'+id+'/header.jpg');}
  if(width>400&&smallHero)push(q.heroImage);
  for(const value of [q.image,q.thumb,...(q.imageAlternatives||[])]){if(width>400&&typeof value==='string'&&/\.steamstatic\.com\/.*\/steam\/(apps|bundles|subs)\//.test(value))push(value.replace(/(?:capsule_(?:sm_)?\d+(?:x\d+)?|header_292x136)\.(jpg|png)/,'capsule_616x353.$1'));push(value);}
  return [...new Set(values)].slice(0,8);
 }
 function homeSelect(items,{limit=12,perPlatform=3}={}){
  const platforms=['pc','xbox','ps','switch'],groups=platforms.map(p=>select(items.filter(q=>q._platform===p),{limit:perPlatform})),out=[];
  for(let round=0;round<perPlatform;round++)for(const group of groups)if(group[round]&&out.length<limit)out.push(group[round]);
  return out;
 }
 const api={select,art,homeSelect};if(typeof module==='object'&&module.exports)module.exports=api;else root.RadarShowcase=api;
})(typeof globalThis!=='undefined'?globalThis:this);
