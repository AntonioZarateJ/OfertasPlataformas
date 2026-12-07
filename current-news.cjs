const {embedded}=require('./console-sources.cjs');
const {events}=require('./news-data.cjs');
const sources=[
 {name:'Steam · Valve',platform:'pc',url:'https://store.steampowered.com/feeds/news.xml',language:'en'},
 {name:'Xbox Wire',platform:'xbox',url:'https://news.xbox.com/en-us/feed/',language:'en'},
 {name:'PlayStation Blog España',platform:'ps',url:'https://blog.es.playstation.com/feed/',language:'es'},
 {name:'Nintendo México',platform:'switch',url:'https://www.nintendo.com/es-mx/whatsnew/',language:'es'}
];
function text(raw){return String(raw||'').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<[^>]*>/g,' ').replace(/&(?:amp|lt|gt|quot|apos|nbsp);|&#(?:x[\da-f]+|\d+);/gi,m=>{const fixed={'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",'&nbsp;':' '};if(fixed[m])return fixed[m];const n=parseInt(m.slice(m[2]==='x'?3:2,-1),m[2]==='x'?16:10);return n>0&&n<=0x10ffff?String.fromCodePoint(n):'';}).replace(/\s+/g,' ').trim();}
function url(raw,host){try{const u=new URL(text(raw));return u.protocol==='https:'&&!u.username&&!u.password&&(!host||u.hostname===host)?u.href:'';}catch{return '';}}
function tag(block,name){return block.match(new RegExp('<'+name+'(?:\\s[^>]*)?>([\\s\\S]*?)<\\/'+name+'>','i'))?.[1]||'';}
const key=s=>text(s).normalize('NFD').replace(/[\u0300-\u036f®™]/g,'').replace(/[^a-z0-9]/gi,'').toLowerCase();
function related(title,platform){const candidates=events.filter(e=>['release','dlc','update'].includes(e.kind)&&e.platforms.includes(platform)).map(e=>({title:e.gameTitle||e.title.split(' · ')[0],image:e.image,start:e.start}));
 if(platform==='pc')for(const [name,id]of [['Team Fortress 2',440],['Counter-Strike 2',730],['Dota 2',570]])candidates.push({title:name,image:'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/'+id+'/header.jpg'});
 return candidates.filter(e=>key(e.title).length>=7&&key(title).includes(key(e.title))).sort((a,b)=>b.title.length-a.title.length)[0];}
function normalize(rows,source,now){return rows.flatMap(q=>{const title=text(q.title).slice(0,240),link=url(q.url,new URL(source.url).hostname),publishedAt=Date.parse(q.date);
 if(!title||!link||!Number.isFinite(publishedAt)||publishedAt>now||now-publishedAt>90*86400000)return [];
 const game=related(title,source.platform);return [{title,url:link,publishedAt,source:source.name,platform:source.platform,language:source.language,image:url(q.image)||url(game?.image),gameTitle:game?.title||'',agendaDate:game?.start&&Date.parse(game.start)>=Math.floor(now/86400000)*86400000?game.start:''}];}).slice(0,24);}
function rssItems(xml,source,now){const rows=[...String(xml).matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].slice(0,60).map(([,block])=>({title:tag(block,'title'),url:tag(block,'link'),date:tag(block,'pubDate'),image:(block.match(/<img\b[^>]*(?:data-src|src)=["'](https:[^"']+)["']/i)||block.match(/<media:(?:content|thumbnail)\b[^>]*url=["']([^"']+)/i))?.[1]}));return normalize(rows,source,now);}
function nintendoNews(html,source,now){const state=embedded(html,'id="__NEXT_DATA__"')?.props?.pageProps?.initialApolloState;return normalize(Object.values(state||{}).filter(q=>q.__typename==='NewsArticle').map(q=>({title:q.title,url:new URL(q['url({"relative":true})']||'',source.url).href,date:q.publishDate,image:q.media?.publicId?'https://assets.nintendo.com/image/upload/f_auto/q_auto/w_640/'+q.media.publicId:''})),source,now);}
function createCurrentNews(fetchImpl,{now=Date.now,ttl=1800000}={}){
 let snapshot,expires=0,pending;
 async function load(){const checkedAt=now(),results=await Promise.allSettled(sources.map(async source=>{const response=await fetchImpl(source.url,{signal:AbortSignal.timeout(8000)});if(!response.ok)throw Error('Fuente no disponible');const body=await response.text(),items=source.platform==='switch'?nintendoNews(body,source,checkedAt):rssItems(body,source,checkedAt);if(!items.length)throw Error('Sin publicaciones recientes');return items;}));
 const states=results.map((r,i)=>({name:sources[i].name,platform:sources[i].platform,status:r.status==='fulfilled'?'ok':'unavailable'})),rows=results.flatMap((r,i)=>r.status==='fulfilled'?r.value:(snapshot?.items||[]).filter(q=>q.platform===sources[i].platform&&checkedAt-q.publishedAt<90*86400000).map(q=>({...q,stale:true})));
 const items=[...new Map(rows.map(q=>[q.url,q])).values()].sort((a,b)=>b.publishedAt-a.publishedAt);
 const missing=sources.flatMap(s=>items.filter(q=>q.platform===s.platform&&!q.image&&!q.stale).slice(0,2));
 for(let i=0;i<missing.length;i+=2)await Promise.allSettled(missing.slice(i,i+2).map(async q=>{const response=await fetchImpl(q.url,{signal:AbortSignal.timeout(2500)});if(!response.ok)return;const html=await response.text();const meta=[...html.matchAll(/<meta\b[^>]*>/gi)].map(m=>m[0]).find(m=>/(?:property|name)=["']og:image["']/i.test(m));q.image=url(meta?.match(/content=["']([^"']+)/i)?.[1]);}));
 return {items,sources:states,checkedAt,stale:states.every(s=>s.status==='unavailable')};}
 return ()=>{if(snapshot&&expires>now())return Promise.resolve(snapshot);if(!pending)pending=load().then(data=>{snapshot=data;expires=now()+(data.sources.some(s=>s.status!=='ok')?300000:ttl);return data;}).finally(()=>pending=null);return pending;};
}
module.exports={createCurrentNews,rssItems,nintendoNews,sources,text};
