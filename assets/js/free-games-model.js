(function(root){
 const categories={keep:{label:'Para conservar',icon:'🎁',note:'Reclámalo durante la promoción y consérvalo según las condiciones de la tienda.',action:'Ver cómo reclamar'},trial:{label:'Prueba temporal',icon:'⏳',note:'El acceso termina con la prueba. No añade una licencia permanente.',action:'Ver prueba'},f2p:{label:'Free-to-play',icon:'🎮',note:'Acceso al juego sin compra inicial. Puede ofrecer compras opcionales.',action:'Jugar gratis'},subscription:{label:'Con suscripción',icon:'🎟️',note:'Requiere el plan indicado. La suscripción tiene costo y el catálogo puede cambiar.',action:'Ver requisitos del plan'},unknown:{label:'Modalidad por confirmar',icon:'🔎',note:'La fuente anuncia acceso a $0; comprueba su duración y requisitos en la tienda.',action:'Consultar condiciones'}};
 const clean=value=>String(value||'').slice(0,6000).replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
 function url(value){try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!/^(localhost|127\.|10\.|192\.168\.|169\.254\.|\[)/.test(u.hostname)?u.href:'';}catch{return '';}}
 function platforms(value){const s=clean(value).toLowerCase(),out=[];if(/\bpc\b|steam|gog|windows|\bitch(?:\.io)?\b|drm-free|ubisoft|ea app/.test(s)||/epic/.test(s)&&!/android|ios|iphone|ipad|mobile/.test(s))out.push('pc');if(/xbox/.test(s))out.push('xbox');if(/playstation|\bps[45]\b/.test(s))out.push('ps');if(/switch|nintendo/.test(s))out.push('switch');return out;}
 function classify(item){
  const text=clean([item.title,item.description,item.instructions].join(' ')).toLowerCase();
  const trial=/free weekend|free play days|free trial|limited[- ]time (?:trial|access)|play for free (?:until|through)|trial version|open beta|playtest|prueba (?:gratuita|temporal)|fin de semana gratis|demo\b/.test(text);
  const membership=text.replace(/(?:no|without|does not require)\s+(?:(?:a|an)\s+)?(?:game pass|ps plus|playstation plus|prime gaming|subscription)(?:\s+required)?|no requiere (?:una )?suscripci[oó]n/g,'');
  const plan=membership.match(/(?:amazon\s+)?prime gaming|xbox game pass|pc game pass|game pass|playstation plus|ps plus|nintendo switch online/);
  if(plan)return {category:'subscription',plan:plan[0],access:trial?'trial':'included'};
  if(/requires? (?:a |an )?(?:paid )?subscription|requiere (?:una )?suscripci[oó]n|subscribers? only|miembros de pago/.test(membership))return {category:'subscription',plan:'Suscripción indicada en la fuente',access:trial?'trial':'included'};
  if(trial)return {category:'trial'};
  if(/free[- ]to[- ]play|\bf2p\b/.test(text))return {category:'f2p'};
  if(/free to keep|keep (?:it )?forever|yours (?:to keep|forever)|claim (?:it |your (?:free )?copy )?(?:for free|and keep)|add (?:the )?game to (?:your )?library|add to your library|conserva(?:r|lo)|para siempre|qu[eé]datelo|permanent(?:ly)? free copy/.test(text))return {category:'keep'};
  return {category:'unknown'};
 }
 function deadline(value){const raw=clean(value);if(!raw||/^n\/?a$/i.test(raw))return null;const day=raw.match(/^(\d{4}-\d{2}-\d{2})(?:[ T]|$)/)?.[1];if(!day||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day)return null;return {day,raw,at:/(?:Z|[+-]\d{2}:?\d{2})$/.test(raw)&&raw.includes('T')?Date.parse(raw):null};}
 function active(item,now=Date.now()){
  if(item.status&&String(item.status).toLowerCase()!=='active')return false;
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
  const end=item.deadline||deadline(item.end_date),start=deadline(item.start_date);
  return (!end||(end.at!==null?end.at>now:end.day>=today))&&(!start||(start.at!==null?start.at<=now:start.day<=today));
 }
 function gamerPower(items,now=Date.now()){
  return (Array.isArray(items)?items:[]).slice(0,500).flatMap(item=>{
   if(!item||!/^game$/i.test(item.type||'')||!active(item,now))return [];
   const ps=platforms(item.platforms),claim=url(item.open_giveaway_url||item.gamerpower_url);if(!ps.length||!claim||!clean(item.title))return [];
   const mode=classify(item),productType=/\bdlc\b|expansion pass|season pass|content pack/i.test(item.title)?'addon':'game';
   return [{id:'gp-'+item.id,source:'GamerPower',sourceUrl:url(item.gamerpower_url)||'https://www.gamerpower.com/',title:clean(item.title),description:clean(item.description),instructions:clean(item.instructions),platforms:ps,store:clean(item.platforms),storeKey:/\(indiegala\)/i.test(item.title)?'indiegala':/epic/i.test(item.platforms)?'epic':/steam/i.test(item.platforms)?'steam':/gog/i.test(item.platforms)?'gog':'all',image:url(item.image||item.thumbnail),imageAlternatives:[url(item.thumbnail)].filter(Boolean),claimUrl:claim,deadline:deadline(item.end_date),checkedAt:now,productType,...mode}];
  });
 }
 function cheapshark(items,stores={},now=Date.now()){
  return (Array.isArray(items)?items:[]).slice(0,100).flatMap(item=>{
   if(item?.salePrice===null||String(item?.salePrice??'').trim()===''||Number(item.salePrice)!==0||!item.title||!item.dealID)return [];
   const store=stores[item.storeID]?.name||({'1':'Steam','7':'GOG','25':'Epic Games Store'}[item.storeID])||'Tienda PC';
   return [{id:'cs-'+item.dealID,source:'CheapShark',sourceUrl:'https://www.cheapshark.com/',title:clean(item.title),description:'Precio de PC publicado a $0. Confirma las condiciones regionales en la tienda.',platforms:['pc'],store,storeKey:({'1':'steam','7':'gog','25':'epic'}[item.storeID])||'all',image:url(item.thumb),imageAlternatives:[],claimUrl:'https://www.cheapshark.com/redirect?dealID='+encodeURIComponent(item.dealID),category:'unknown',checkedAt:now,deadline:null}];
  });
 }
 function freeToGame(items,now=Date.now()){
  return (Array.isArray(items)?items:[]).slice(0,600).flatMap(item=>{const claim=url(item.game_url);return claim&&item.title&&/pc|windows/i.test(item.platform||'')?[{id:'ftg-'+item.id,source:'FreeToGame',sourceUrl:url(item.freetogame_profile_url)||'https://www.freetogame.com/',title:clean(item.title),description:'Juego free-to-play · '+clean(item.genre||'PC'),platforms:['pc'],store:clean(item.publisher||'Sitio del juego'),storeKey:'all',image:url(item.thumbnail),imageAlternatives:[],claimUrl:claim,category:'f2p',checkedAt:now,deadline:null}]:[];});
 }
 function promotionKey(q){return [q.storeKey,clean(q.title).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\((?:epic games(?: store)?|steam|gog|indiegala)(?: pc)?\)/g,'').replace(/\b(?:giveaway|free game)\s*$/g,'').replace(/[^a-z0-9]+/g,' ').trim()].join('|');}
 function merge(items){const direct=new Set(items.filter(q=>q.origin==='direct').map(promotionKey)),seen=new Set();return items.filter(item=>{if(item.origin!=='direct'&&direct.has(promotionKey(item)))return false;const key=[clean(item.title).toLowerCase(),item.category,item.access||'',[...item.platforms].sort().join(','),item.storeKey,item.claimUrl].join('|');if(seen.has(key))return false;seen.add(key);return true;});}
 function direct(data){return [...(data.items||[]),...(data.expired||[])].filter(q=>q.origin==='direct'&&q.category==='keep'&&q.title&&url(q.claimUrl)&&url(q.sourceUrl)&&Array.isArray(q.platforms)&&q.platforms.every(p=>['pc','xbox','ps','switch'].includes(p))).map(q=>({...q,title:clean(q.title),image:url(q.image),claimUrl:url(q.claimUrl),sourceUrl:url(q.sourceUrl)}));}
 function official(data){return (Array.isArray(data?.items)?data.items:[]).slice(0,2500).flatMap(q=>{const claim=url(q.claimUrl),source=url(q.sourceUrl),ps=Array.isArray(q.platforms)?q.platforms.filter(p=>['pc','ps','xbox','switch'].includes(p)):[],ids=Array.isArray(q.planIds)?q.planIds.filter(id=>/^[a-z-]{1,40}$/.test(id)):[];if(!q.title||!claim||!source||!ps.length||!['subscription','f2p'].includes(q.category)||q.category==='subscription'&&!ids.length)return [];return [{...q,title:clean(q.title),plan:clean(q.plan),store:clean(q.store),retention:clean(q.retention),hardware:clean(q.hardware),source:clean(q.source),claimUrl:claim,sourceUrl:source,platforms:ps,planIds:ids,image:url(q.image),imageAlternatives:[],origin:'official'}];});}
 function select(items,{platform='pc',store='all',category='all',plan='all',region='',now=Date.now()}={}){return merge(items).filter(item=>item.platforms.includes(platform)&&(!region||!['official','direct'].includes(item.origin)||item.region==='international'||item.region===region)&&(store==='all'||item.storeKey===store)&&(category==='all'||item.category===category)&&(plan==='all'||item.category!=='subscription'||item.planIds?.includes(plan))&&active(item,now)).sort((a,b)=>['keep','trial','subscription','unknown','f2p'].indexOf(a.category)-['keep','trial','subscription','unknown','f2p'].indexOf(b.category)||((a.deadline?.day||'9999').localeCompare(b.deadline?.day||'9999')));}
 const api={direct,promotionKey,categories,clean,url,platforms,classify,deadline,active,gamerPower,cheapshark,freeToGame,official,merge,select};if(typeof module==='object'&&module.exports)module.exports=api;else root.freeGamesModel=api;
})(typeof globalThis!=='undefined'?globalThis:this);
