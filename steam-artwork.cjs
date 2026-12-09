const {BoundedCache}=require('./bounded-cache.cjs');
const clients=new WeakMap();
const verifiedEditionArt={'sub:1251933':{title:'Grand Theft Auto V Enhanced & Great White Shark Card',image:'https://gaming-cdn.com/images/products/1804/616x353/grand-theft-auto-v-enhanced-and-great-white-shark-card-pc-rockstar-cover.jpg?v=1754320375',source:'https://www.instant-gaming.com/en/1804-buy-grand-theft-auto-v-enhanced-and-great-white-shark-card-pc-rockstar/'}};
function steamProductArtwork(html,id){
 const match=/^(bundle|sub):(\d+)$/.exec(id);if(!match)return [];
 const directory=match[1]==='bundle'?'bundles':'subs';
 const images=[];
 for(const tag of html.matchAll(/<(?:img|meta)\b[^>]*>/gi)){
  const attributes=Object.fromEntries([...tag[0].matchAll(/([\w:-]+)\s*=\s*["']([^"']*)["']/g)].map(m=>[m[1].toLowerCase(),m[2]]));
  const primary=/\bpackage_header\b/.test(attributes.class||'');
  if(!primary&&!['og:image','twitter:image'].includes(attributes.property||attributes.name))continue;
  const value=(primary?attributes.src:attributes.content)||'';
  try{const url=new URL(value.replace(/&amp;/g,'&'));if(url.protocol!=='https:'||url.username||url.password||!(url.hostname.endsWith('.steamstatic.com')||url.hostname==='steamcdn-a.akamaihd.net')||!url.pathname.includes('/steam/'+directory+'/'+match[2]+'/'))continue;
   images.push({url:url.href,primary});}catch{}
 }
 return [...new Set(images.sort((a,b)=>Number(b.primary)-Number(a.primary)).map(image=>image.url))];
}
async function enrichSteamArtwork(editions,region,fetchImpl){
 for(const quote of editions){const art=verifiedEditionArt[quote.id];if(!quote.image&&art&&String(quote.title).replace(/[^a-z0-9]/gi,'').toLowerCase()===art.title.replace(/[^a-z0-9]/gi,'').toLowerCase()){quote.image=art.image;quote.artworkSource=art.source;}}
 if(!clients.has(fetchImpl))clients.set(fetchImpl,{cache:new BoundedCache({maxEntries:500,maxBytes:512*1024}),pending:new Map()});
 const {cache,pending}=clients.get(fetchImpl);
 async function artwork(quote){
  const saved=cache.get(quote.id);if(saved?.expires>Date.now())return saved.images;
  if(pending.has(quote.id))return pending.get(quote.id);
  if(pending.size>=6)return [];
  const [type,id]=quote.id.split(':');
  const work=(async()=>{
   let images=[];
   try{const response=await fetchImpl('https://store.steampowered.com/'+type+'/'+id+'/?cc='+region.toLowerCase()+'&l=spanish',{signal:AbortSignal.timeout(3000)});
    if(response.ok)images=steamProductArtwork(await response.text(),quote.id);
   }catch{}
   if(!images.length&&type==='sub'&&quote.title){try{const response=await fetchImpl('https://store.steampowered.com/api/packagedetails?packageids='+id+'&cc='+region.toLowerCase(),{signal:AbortSignal.timeout(2500)});if(response.ok){const result=(await response.json())[id],data=result?.success?result.data:null,key=s=>String(s||'').replace(/[^a-z0-9]/gi,'').toLowerCase();if(data&&key(data.name)===key(quote.title)){for(const value of [data.header_image,data.small_logo]){try{const image=new URL(value);if(image.protocol==='https:'&&!image.username&&!image.password&&image.hostname.endsWith('.steamstatic.com'))images.push(image.href);}catch{}}}}}catch{}}
   cache.set(quote.id,{images,expires:Date.now()+(images.length?86400000:900000)});return images;
  })().finally(()=>pending.delete(quote.id));pending.set(quote.id,work);return work;
 }

 const targets=editions.filter(q=>/^(?:bundle|sub):\d+$/.test(q.id)&&!q.image).slice(0,8);
 for(let offset=0;offset<targets.length;offset+=3)await Promise.all(targets.slice(offset,offset+3).map(async quote=>{
  const images=await artwork(quote);if(images.length){quote.image=images[0];quote.imageAlternatives=images.slice(1);}
 }));
 return editions;
}
module.exports={steamProductArtwork,enrichSteamArtwork};
