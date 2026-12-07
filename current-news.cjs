const {embedded}=require('./console-sources.cjs');
const {events}=require('./news-data.cjs');
const sources=[
 {name:'Steam · Valve',platform:'pc',url:'https://store.steampowered.com/feeds/news.xml',language:'en'},
 {name:'Xbox Wire',platform:'xbox',url:'https://news.xbox.com/en-us/feed/',language:'en'},
 {name:'PlayStation Blog España',platform:'ps',url:'https://blog.es.playstation.com/feed/',language:'es'},
 {name:'Nintendo México',platform:'switch',url:'https://www.nintendo.com/es-mx/whatsnew/',language:'es'},
 {name:'VidaExtra',platform:'general',url:'https://www.vidaextra.com/index.xml',language:'es',editorial:true,limit:40},
 {name:'3DJuegos',platform:'general',url:'https://www.3djuegos.com/index.xml',language:'es',editorial:true,limit:40},
 {name:'PC Gamer',platform:'pc',url:'https://www.pcgamer.com/rss/',language:'en',editorial:true,limit:50}
];
function text(raw){return String(raw||'').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<[^>]*>/g,' ').replace(/&(?:amp|lt|gt|quot|apos|nbsp);|&#(?:x[\da-f]+|\d+);/gi,m=>{const fixed={'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",'&nbsp;':' '};if(fixed[m])return fixed[m];const n=parseInt(m.slice(m[2]==='x'?3:2,-1),m[2]==='x'?16:10);return n>0&&n<=0x10ffff?String.fromCodePoint(n):'';}).replace(/\s+/g,' ').trim();}
function url(raw,host){try{const u=new URL(text(raw));return u.protocol==='https:'&&!u.username&&!u.password&&(!host||u.hostname===host)?u.href:'';}catch{return '';}}
function tag(block,name){return block.match(new RegExp('<'+name+'(?:\\s[^>]*)?>([\\s\\S]*?)<\\/'+name+'>','i'))?.[1]||'';}
const key=s=>text(s).normalize('NFD').replace(/[\u0300-\u036f®™]/g,'').replace(/[^a-z0-9]/gi,'').toLowerCase();
function topicsFor(title,tags=''){
 const value=text(title+' '+tags).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase(),topics=[];
 for(const [topic,re]of [
  ['rumor',/\b(?:rumou?r|reportedly|insider|filtracion|filtrado|leak|leaked|unconfirmed)\b/],
  ['subscription',/\b(?:game pass|ps plus|playstation plus|prime gaming|amazon prime|prime members|nintendo switch online|suscripcion|subscription)\b/],
  ['free',/\b(?:free|gratis|gratuito|gratuitos|giveaway|free-to-play|prueba gratuita)\b/],
  ['deal',/\b(?:oferta|ofertas|rebaja|rebajas|descuento|descuentos|sale|sales|deal|deals|discount|discounts)\b/],
  ['hardware',/\b(?:hardware|gpu|gpus|cpu|cpus|rtx|radeon|geforce|procesador|procesadores|processors|graphics card|steam deck)\b/],
  ['dlc',/\b(?:dlc|expansion|expansiones|season pass|pase de temporada)\b/],
  ['update',/\b(?:actualizacion|actualizaciones|parche|patch|update|updates)\b/],
  ['release',/\b(?:lanzamiento|lanzamientos|estreno|estrenos|release date|launches|launching|out now|available now|ya disponible)\b/],
  ['event',/\b(?:evento|eventos|event|showcase|festival|game awards|gamescom|blizzcon)\b/],
  ['announcement',/\b(?:anuncia|anuncio|anuncian|announces|announced|reveal|revealed|trailer)\b/]
 ])if(re.test(value))topics.push(topic);
 const selected=topics.includes('subscription')?topics.filter(q=>q!=='free'):topics;return selected.length?selected:['news'];
}
function platformsFor(title,tags,source){
 const value=text(title+' '+tags),platforms=[];
 for(const [p,re]of [['pc',/\b(?:PC|Steam|Epic Games|GOG|Windows)\b/i],['xbox',/\b(?:Xbox|Game Pass)\b/i],['ps',/\b(?:PlayStation|PS4|PS5|PS Plus)\b/i],['switch',/\b(?:Nintendo|Switch)\b/i]])if(re.test(value))platforms.push(p);
 if(source.platform!=='general'&&(!source.editorial||!platforms.length)&&!platforms.includes(source.platform))platforms.push(source.platform);
 return platforms;
}
function related(title,platform){const candidates=events.filter(e=>['release','dlc','update'].includes(e.kind)&&e.platforms.includes(platform)).map(e=>({title:e.gameTitle||e.title.split(' · ')[0],image:e.image,start:e.start}));
 if(platform==='pc')for(const [name,id]of [['Team Fortress 2',440],['Counter-Strike 2',730],['Dota 2',570]])candidates.push({title:name,image:'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/'+id+'/header.jpg'});
 return candidates.filter(e=>key(e.title).length>=7&&key(title).includes(key(e.title))).sort((a,b)=>b.title.length-a.title.length)[0];}
function normalize(rows,source,now){return rows.flatMap(q=>{const title=text(q.title).slice(0,240),link=url(q.url,new URL(source.url).hostname),publishedAt=Date.parse(q.date);
 if(!title||!link||!Number.isFinite(publishedAt)||publishedAt>now||now-publishedAt>90*86400000)return [];
 if(source.editorial&&source.platform==='general'&&/\/(?:literatura|cine|series|anime|manga-anime|fenomeno-fan|cultura|television)\//i.test(new URL(link).pathname))return [];
 const platforms=platformsFor(title,q.tags,source),gamePlatform=platforms.find(p=>related(title,p)),game=gamePlatform?related(title,gamePlatform):null,topics=topicsFor(title,q.tags);
 const canonical=new URL(link);for(const name of [...canonical.searchParams.keys()])if(/^utm_|^fbclid$|^gclid$/i.test(name))canonical.searchParams.delete(name);canonical.hash='';
 return [{title,url:canonical.href,publishedAt,source:source.name,sourceKind:source.editorial?'editorial':'official',platform:platforms[0]||'general',platforms,topics,category:topics[0],language:source.language,image:url(q.image)||url(game?.image),gameTitle:game?.title||'',gamePlatform,agendaDate:game?.start&&Date.parse(game.start)>=Math.floor(now/86400000)*86400000?game.start:''}];}).slice(0,source.limit||24);}
function rssItems(xml,source,now){const rows=[...String(xml).matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].slice(0,60).map(([,block])=>({title:tag(block,'title'),url:tag(block,'link'),date:tag(block,'pubDate'),tags:[...block.matchAll(/<category\b[^>]*>([\s\S]*?)<\/category>/gi)].map(m=>text(m[1])).join(' '),image:(block.match(/<media:(?:content|thumbnail)\b[^>]*url=["']([^"']+)/i)||block.match(/<enclosure\b[^>]*url=["']([^"']+)["'][^>]*type=["']image\//i)||block.match(/<img\b[^>]*(?:data-src|src)=["'](https:[^"']+)["']/i))?.[1]}));return normalize(rows,source,now);}
function nintendoNews(html,source,now){const state=embedded(html,'id="__NEXT_DATA__"')?.props?.pageProps?.initialApolloState;return normalize(Object.values(state||{}).filter(q=>q.__typename==='NewsArticle').map(q=>({title:q.title,url:new URL(q['url({"relative":true})']||'',source.url).href,date:q.publishDate,image:q.media?.publicId?'https://assets.nintendo.com/image/upload/f_auto/q_auto/w_640/'+q.media.publicId:''})),source,now);}
function createCurrentNews(fetchImpl,{now=Date.now,ttl=1800000}={}){
 let snapshot,expires=0,pending;
 async function load(){const checkedAt=now(),results=await Promise.allSettled(sources.map(async source=>{const response=await fetchImpl(source.url,{signal:AbortSignal.timeout(8000)});if(!response.ok)throw Error('Fuente no disponible');const body=await response.text(),items=source.platform==='switch'?nintendoNews(body,source,checkedAt):rssItems(body,source,checkedAt);if(!items.length)throw Error('Sin publicaciones recientes');return items;}));
 const states=results.map((r,i)=>({name:sources[i].name,platform:sources[i].platform,status:r.status==='fulfilled'?'ok':'unavailable'})),rows=results.flatMap((r,i)=>r.status==='fulfilled'?r.value:(snapshot?.items||[]).filter(q=>q.source===sources[i].name&&checkedAt-q.publishedAt<90*86400000).map(q=>({...q,stale:true})));
 const items=[...new Map(rows.map(q=>[q.url,q])).values()].sort((a,b)=>b.publishedAt-a.publishedAt);
 const previous=new Map((snapshot?.items||[]).map(q=>[q.url,q.image]));for(const q of items)if(!q.image)q.image=previous.get(q.url)||'';
 const missing=sources.flatMap(s=>items.filter(q=>q.source===s.name&&!q.image&&!q.stale).slice(0,2)).slice(0,6);
 for(let i=0;i<missing.length;i+=2)await Promise.allSettled(missing.slice(i,i+2).map(async q=>{const response=await fetchImpl(q.url,{signal:AbortSignal.timeout(2500)});if(!response.ok)return;const html=await response.text();const meta=[...html.matchAll(/<meta\b[^>]*>/gi)].map(m=>m[0]).find(m=>/(?:property|name)=["']og:image["']/i.test(m));q.image=url(meta?.match(/content=["']([^"']+)/i)?.[1]);}));
 return {items,sources:states,checkedAt,stale:states.every(s=>s.status==='unavailable')};}
 return ()=>{if(snapshot&&expires>now())return Promise.resolve(snapshot);if(!pending)pending=load().then(data=>{snapshot=data;expires=now()+(data.sources.some(s=>s.status!=='ok')?300000:ttl);return data;}).finally(()=>pending=null);return pending;};
}
module.exports={createCurrentNews,rssItems,nintendoNews,sources,text,topicsFor,platformsFor};
