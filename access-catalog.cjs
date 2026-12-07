const {publicFetch}=require('./public-fetch.cjs');
const {embedded,nintendoSearchItems}=require('./console-sources.cjs');
const {BoundedCache}=require('./bounded-cache.cjs');
const free=require('./assets/js/free-games-model.js');
const locales={MX:'es-mx',US:'en-us',ES:'es-es',GB:'en-gb',BR:'pt-br',JP:'ja-jp'};
const plans={
 'gp-ultimate':'Xbox Game Pass Ultimate','gp-premium':'Xbox Game Pass Premium','gp-essential':'Xbox Game Pass Essential','gp-pc':'PC Game Pass',
 'ps-essential':'PlayStation Plus Essential','ps-extra':'PlayStation Plus Extra','ps-deluxe':'PlayStation Plus Deluxe / Premium',
 'nso':'Nintendo Switch Online','nso-expansion':'Nintendo Switch Online + Paquete de expansión','prime':'Amazon Prime · juegos para PC'
};
function base(fields,now){return {category:'subscription',access:'catalog',deadline:null,checkedAt:now,storeKey:'all',imageAlternatives:[],...fields};}
function freeItem(q,platform,region,source,sourceUrl,now){return base({id:'official-free-'+q.id,title:q.title,image:q.image,platforms:[platform],region,source,sourceUrl,store:q.store,claimUrl:q.url,category:'f2p',access:'f2p',planIds:[],hardware:q.edition,retention:'Juego publicado como gratuito en la tienda oficial. Puede incluir compras opcionales; confirma las funciones y requisitos de tu cuenta.'},now);}
function xboxFreeItems(html,region,now){
 const source='https://www.xbox.com/'+locales[region]+'/games/free-to-play',items=[];
 for(const [,block]of html.matchAll(/(<a\b[^>]*class="[^"]*\bgameDivLink\b[^"]*"[\s\S]*?<\/a>)/g)){
  const title=free.clean(block.match(/<h4\b[^>]*>([\s\S]*?)<\/h4>/)?.[1]),link=free.url(block.match(/href="([^"]+)"/)?.[1]?.replace(/&amp;/g,'&')),image=free.url(block.match(/<img\b[^>]*src="([^"]+)"/)?.[1]?.replace(/&amp;/g,'&'));
  if(!title||!link||!link.toLowerCase().startsWith('https://www.xbox.com/'+locales[region]+'/games/store/')||/windows|\bpack\b|starter|dlc/i.test(title))continue;
  const id=new URL(link).pathname.split('/').pop();items.push(freeItem({id,title,image,url:link,store:'Xbox · free-to-play',edition:'Xbox · confirma consola en la tienda'},'xbox',region,'Xbox free-to-play',source,now));
 }
 if(!items.length)throw Error('Escaparate gratuito Xbox no disponible');return items;
}
function nintendoFreeItems(hits,region,now){
 const eligible=hits.filter(q=>q.eshopDetails?.productType==='TITLE'&&q.price?.finalPrice===0&&q.price?.regPrice===0&&!q.isDemo&&!q.eshopDetails?.isDemo&&!/demo|trial|Nintendo Classics|Nintendo Switch Online|\bpack\b|starter|paquete|DLC/i.test(q.title||''));
 return nintendoSearchItems(eligible,region).map(q=>{
  const item=freeItem(q,'switch',region,'Nintendo eShop','https://www.nintendo.com/'+locales[region]+'/store/games/',now),key=q.title.replace(/[®™©]/g,'').normalize('NFKD').replace(/[^a-z0-9]/gi,'').toLowerCase();
  if(['tetris99','fzero99'].includes(key))Object.assign(item,{category:'subscription',access:'catalog',planIds:['nso','nso-expansion'],plan:plans.nso,sourceUrl:q.url,retention:'La descarga cuesta $0, pero jugar requiere Nintendo Switch Online activo. Los contenidos adicionales de pago no están incluidos.'});
  return item;
 });
}
function psFreeItems(html,region,now){
 const source='https://www.playstation.com/'+locales[region]+'/editorial/great-free-to-play-games-on-playstation-4/',heads=[...html.matchAll(/<h[234]\b[^>]*>([\s\S]*?)<\/h[234]>/gi)],items=[];
 for(let i=0;i<heads.length;i++){
  const h=heads[i];if(!/^<h[34]/i.test(h[0]))continue;const title=free.clean(h[1]),body=html.slice(h.index,heads[i+1]?.index||html.length);
  if(!/Juega gratis|Play (?:for )?free|Jogar gr[aá]tis/i.test(body)||/demo|\bpack\b|starter/i.test(title))continue;
  const link=body.match(/<a\b[^>]*href="((?:https:\/\/www.playstation.com)?\/[a-z-]+\/games\/[^"?#]+)"[^>]*>[\s\S]*?(?:Juega gratis|Play (?:for )?free|Jogar gr[aá]tis)[\s\S]*?<\/a>/i)?.[1];
  const url=link&&free.url(new URL(link,'https://www.playstation.com').href);if(!url||!url.startsWith('https://www.playstation.com/'+locales[region]+'/games/'))continue;
  const before=html.slice(heads[i-1]?.index||0,h.index),images=[...before.matchAll(/(?:src|data-src)="(https:\/\/gmedia\.playstation\.com[^" ]+)"/g)],image=free.url(images.at(-1)?.[1]?.replace(/&amp;/g,'&'));
  items.push(freeItem({id:new URL(url).pathname,title,image,url,store:'PlayStation · selección free-to-play',edition:'PS4 / PS5 · confirma consola en la ficha'},'ps',region,'PlayStation free-to-play',source,now));
 }if(!items.length)throw Error('Selección gratuita no disponible');return items;
}
function psItems(data,group,region,now){
 if(!Array.isArray(data))throw Error('Catálogo PlayStation no disponible');
 const planIds=group==='plus-monthly-games-list'?['ps-essential','ps-extra','ps-deluxe']:group==='plus-classics-list'?['ps-deluxe']:['ps-extra','ps-deluxe'];
 return data.flatMap(bucket=>Array.isArray(bucket.games)?bucket.games:[]).flatMap(q=>{
  const link=free.url(q.conceptUrl);if(!q.name||!link||!link.startsWith('https://store.playstation.com/'+locales[region]+'/concept/')||Date.parse(q.releaseDate)>now)return [];
  return [base({id:'psplus-'+group+'-'+q.conceptId,title:free.clean(q.name),image:free.url(q.imageUrl),platforms:['ps'],region,planIds,plan:plans[planIds[0]],store:'PlayStation Plus · '+(group==='plus-monthly-games-list'?'Juegos mensuales':group==='plus-classics-list'?'Clásicos':'Catálogo de juegos'),hardware:(q.device||[]).join(' / '),source:'PlayStation Plus',sourceUrl:'https://www.playstation.com/'+locales[region]+'/ps-plus/games/',claimUrl:link,access:group==='plus-monthly-games-list'?'monthly':'catalog',retention:group==='plus-monthly-games-list'?'Añádelo a tu biblioteca durante el periodo de reclamación. Necesitas PS Plus activo para jugar.':'Puedes jugar mientras siga en el catálogo y mantengas un plan compatible.'},now)];
 });
}
function nintendoItems(html,region,now){
 const data=embedded(html,'id="__NEXT_DATA__"'),groups=data.props?.pageProps?.page?.classicGamesData;
 if(!groups||typeof groups!=='object')throw Error('Catálogo Nintendo no disponible');
 const source='https://www.nintendo.com/'+locales[region]+'/online/nintendo-switch-online/classic-games/';
 return Object.entries(groups).flatMap(([consoleName,items])=>{
  if(!Array.isArray(items))return [];
  const planIds=/^(NES|Super NES|Game Boy)$/.test(consoleName)?['nso','nso-expansion']:['nso-expansion'];
  return items.flatMap(q=>{const title=free.clean(q.caption||q.alt),asset=q.primary?.assetPath;if(!title||!asset||typeof asset!=='string'||asset.length>900||asset.includes('..'))return [];
   return [base({id:'nso-'+(q.__entryId||consoleName+'-'+title),title,image:'https://assets.nintendo.com/image/upload/f_auto/q_auto/w_640/'+asset,platforms:['switch'],region,planIds,plan:plans[planIds[0]],store:'Nintendo Classics · '+consoleName,hardware:consoleName==='GameCube'?'Solo Nintendo Switch 2':'Nintendo Switch / Switch 2',source:'Nintendo Switch Online',sourceUrl:source,claimUrl:source,retention:'Acceso dentro de la biblioteca de '+consoleName+'. Requiere la aplicación del catálogo y una suscripción activa; no es una copia independiente.'},now)];
  });
 });
}
function xboxItems(data,membership,platform,region,now){
 if(!Array.isArray(data.Products))throw Error('Fichas Xbox no disponibles');
 return data.Products.flatMap(q=>{
  const ids=membership.get(q.ProductId),info=q.LocalizedProperties?.[0];if(!ids?.length||!info?.ProductTitle||q.ProductType!=='Game'||q.Properties?.IsDemo||Date.parse(q.MarketProperties?.[0]?.OriginalReleaseDate)>now)return [];
  const images=(info.Images||[]).filter(q=>q.Uri),art=images.find(i=>i.ImagePurpose==='BoxArt')||images.find(i=>i.ImagePurpose==='Poster')||images.find(i=>i.ImagePurpose==='SuperHeroArt');
  return [base({id:'gamepass-'+q.ProductId,title:free.clean(info.ProductTitle),image:art?free.url(art.Uri.startsWith('//')?'https:'+art.Uri:art.Uri):'',platforms:[platform],region,planIds:ids,plan:ids.map(id=>plans[id]).join(' / '),store:platform==='pc'?'Game Pass · PC':'Game Pass · consola',hardware:platform==='pc'?'PC Windows':'Xbox · confirma la consola compatible en la ficha',source:'Xbox Game Pass',sourceUrl:'https://www.xbox.com/'+locales[region]+'/xbox-game-pass/games',claimUrl:'https://www.xbox.com/'+locales[region]+'/games/store/-/'+q.ProductId,retention:'Puedes jugar mientras siga en el catálogo y mantengas un plan compatible. El juego no pasa a ser de tu propiedad.'},now)];
 });
}
function amazonItems(html,now){
 const date=new Date(now),month=new Intl.DateTimeFormat('en-US',{month:'long',timeZone:'America/Mexico_City'}).format(date),year=Number(new Intl.DateTimeFormat('en-US',{year:'numeric',timeZone:'America/Mexico_City'}).format(date));
 const source='https://www.amazongamestudios.com/en-us/news/articles/luna-'+month.toLowerCase()+'-'+year;
 const marker=html.search(/Prime members can find the following PC titles|<h[23][^>]*>\s*PC:/i);if(marker<0)throw Error('Anuncio de reclamaciones no disponible');
 const section=html.slice(marker,html.indexOf('</ul>',marker)+5);if(!section)return [];
 return [...section.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)].flatMap(([,raw])=>{
  const plain=free.clean(raw).replace(/&amp;/g,'&').replace(/&ndash;|&#8211;/g,'–').replace(/&rsquo;|&#8217;/g,"'");
  const m=plain.match(new RegExp('^(.+?)\\s*\\('+month+'\\s+(\\d{1,2}),\\s*(.+?)\\)'));if(!m)return [];
  const start=year+'-'+new Intl.DateTimeFormat('en-US',{month:'2-digit',timeZone:'America/Mexico_City'}).format(date)+'-'+m[2].padStart(2,'0');if(!free.active({start_date:start},now))return [];
  return [base({id:'prime-'+start+'-'+m[1],title:m[1],image:'',platforms:['pc'],region:'international',planIds:['prime'],plan:plans.prime,source:'Amazon Prime',sourceUrl:source,store:'Amazon Prime · '+m[3],storeKey:/epic/i.test(m[3])?'epic':/gog/i.test(m[3])?'gog':'all',claimUrl:'https://luna.amazon.com/claims/home?filter=Game',access:'claim',availability:'announced',start_date:start,retention:'Juego para reclamar con Prime y conservar según las condiciones del canje. Amazon anuncia la fecha de inicio; confirma el cierre y la elegibilidad de tu país en la página de reclamación.'},now)];
 });
}
function createAccessCatalog({fetchImpl=publicFetch,now=Date.now,ttl=6*3600000,pause=ms=>new Promise(r=>setTimeout(r,ms)),artwork=async()=>'',snapshots=null,serveStale=false}={}){
 const cache=new BoundedCache({maxEntries:32,maxBytes:8*1024*1024}),pending=new Map();let active=0;const queue=[];
 async function gate(job){if(active>=2)await new Promise(resolve=>queue.push(resolve));active++;try{return await job();}finally{active--;queue.shift()?.();}}
 async function read(url,json=true,options={}){const r=await fetchImpl(url,{...options,signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error('Fuente no disponible');return json?r.json():r.text();}
 async function nintendoFree(region){
  const items=[];let complete=false;
  for(let page=0;page<10;page++){
   const params=new URLSearchParams({query:'',hitsPerPage:'100',page:String(page),filters:'price.finalPrice=0'});
   const data=await read('https://u3b6gr4ua3-dsn.algolia.net/1/indexes/*/queries',true,{method:'POST',headers:{'Content-Type':'application/json','x-algolia-api-key':'a29c6927638bfd8cee23993e51e721c9','x-algolia-application-id':'U3B6GR4UA3'},body:JSON.stringify({requests:[{indexName:'store_game_'+locales[region].replace('-','_'),params:params.toString()}]})});
   const result=data.results?.[0];if(!Array.isArray(result?.hits))throw Error('Juegos gratuitos no disponibles');items.push(...nintendoFreeItems(result.hits,region,now()));if(result.page+1>=result.nbPages){complete=true;break;}await pause(160);
  }return {items,complete};
 }
 async function psFree(region){return {items:psFreeItems(await read('https://www.playstation.com/'+locales[region]+'/editorial/great-free-to-play-games-on-playstation-4/',false),region,now()),complete:true};}
 async function gamepass(platform,region){
  const until=now()+25000;
  const variants=platform==='pc'?[['gp-pc','609d944c-d395-4c0a-9ea4-e9f39b52c1ad','cfq7ttc0kgq8'],['gp-ultimate','97c6c862-d28a-4907-a3d5-c401f2296a53','cfq7ttc0khs0']]:[['gp-essential','34031711-5a70-4196-bab7-45757dc2294e','cfq7ttc0k5dj'],['gp-premium','09a72c0d-c466-426a-9580-b78955d8173a','cfq7ttc0p85b'],['gp-ultimate','97c6c862-d28a-4907-a3d5-c401f2296a53','cfq7ttc0khs0']];
  const membership=new Map();let failed=0;
  for(const [plan,id,subscription]of variants){try{const u=new URL('https://catalog.gamepass.com/sigls/v3');u.search=new URLSearchParams({id,language:locales[region],market:region,platformContext:platform==='pc'?'pc':'ConsoleGen8;ConsoleGen9',subscriptionContext:subscription});const rows=await read(u.href);if(!Array.isArray(rows)||!rows[0]?.siglId)throw Error('Lista no disponible');for(const q of rows)if(/^[A-Z0-9]{12}$/.test(q.id||'')){if(!membership.has(q.id))membership.set(q.id,[]);membership.get(q.id).push(plan);}}catch{failed++;}}
  if(failed===variants.length)throw Error('Game Pass no disponible');
  const ids=[...membership.keys()].slice(0,1200),items=[];let complete=!failed&&membership.size<=1200;
  for(let i=0;i<ids.length;i+=20){if(now()>until){complete=false;break;}try{const u=new URL('https://displaycatalog.mp.microsoft.com/v7.0/products');u.search=new URLSearchParams({bigIds:ids.slice(i,i+20).join(','),market:region,languages:locales[region]});items.push(...xboxItems(await read(u.href),membership,platform,region,now()));}catch{complete=false;}await pause(160);}
  return {items,complete};
 }
 async function load(platform,region){
  const sources=platform==='ps'?['plus-monthly-games-list','plus-games-list','plus-classics-list'].map(group=>({name:'PlayStation Plus · '+group,run:async()=>({items:psItems(await read('https://www.playstation.com/bin/imagic/gameslist?'+new URLSearchParams({locale:locales[region],categoryList:group})),group,region,now()),complete:true})})):platform==='switch'?[{name:'Nintendo Switch Online',run:async()=>{if(!['MX','US','BR'].includes(region))throw Error('Región no compatible');return {items:nintendoItems(await read('https://www.nintendo.com/'+(region==='US'?'us':locales[region])+'/online/nintendo-switch-online/classic-games/',false),region,now()),complete:true};}}]:[{name:'Xbox Game Pass',run:()=>gamepass(platform,region)},...(platform==='pc'?[{name:'Amazon Prime',run:async()=>{const d=new Date(now()),month=new Intl.DateTimeFormat('en-US',{month:'long',year:'numeric',timeZone:'America/Mexico_City'}).format(d).toLowerCase().replace(' ','-');return {items:amazonItems(await read('https://www.amazongamestudios.com/en-us/news/articles/luna-'+month,false),now()),complete:true};}}]:[])];
  if(platform==='xbox')sources.push({name:'Xbox free-to-play',run:async()=>({items:xboxFreeItems(await read('https://www.xbox.com/'+locales[region]+'/games/free-to-play',false),region,now()),complete:true})});
  if(platform==='switch')sources.push({name:'Nintendo eShop · gratuitos',run:()=>nintendoFree(region)});
  if(platform==='ps')sources.push({name:'PlayStation · gratuitos',run:()=>psFree(region)});
  const results=await Promise.allSettled(sources.map(s=>s.run())),items=[],states=[];
  results.forEach((result,i)=>{if(result.status==='fulfilled'){items.push(...result.value.items);states.push({name:sources[i].name,status:result.value.complete?'ok':'partial'});}else states.push({name:sources[i].name,status:'unavailable'});});
  for(const q of items.filter(q=>q.source==='Amazon Prime'&&!q.image).slice(0,4))try{q.image=free.url(await artwork(q.title));}catch{}
  return {items:free.merge(items),sources:states,checkedAt:now(),platform,region,plans};
 }
 function refresh(platform,region,key,hit){
  if(pending.has(key))return pending.get(key);
  const work=gate(async()=>{const data=await load(platform,region);if(data.sources.some(s=>s.status==='ok'||s.status==='partial')){cache.set(key,data);snapshots?.write(data);return data;}const fallback=hit&&now()-hit.checkedAt<24*3600000?{...hit,sources:data.sources,stale:true}:data;cache.set(key,{...fallback,retryAt:now()+10*60000});return fallback;}).finally(()=>pending.delete(key));pending.set(key,work);return work;
 }
 async function get(platform,region){
  if(!['pc','xbox','ps','switch'].includes(platform)||!locales[region])throw new TypeError('Plataforma o región inválida');
  const key=platform+'|'+region;let hit=cache.get(key);if(!hit){hit=snapshots?.read(platform,region);if(hit)cache.set(key,hit);}const freshFor=hit?.sources.every(s=>s.status==='ok')?ttl:Math.min(ttl,10*60000);if(hit&&now()-hit.checkedAt<freshFor)return hit;
  if(hit&&hit.retryAt>now()&&now()-hit.checkedAt<24*3600000)return {...hit,stale:true};
  if(pending.size>=12&&!pending.has(key))return hit&&now()-hit.checkedAt<24*3600000?{...hit,stale:true}:{items:[],sources:[{name:'Catálogos oficiales',status:'busy'}],refreshing:true,checkedAt:null,platform,region,plans};
  const work=refresh(platform,region,key,hit);if(serveStale&&hit&&now()-hit.checkedAt<24*3600000){void work.catch(()=>{});return {...hit,stale:true,refreshing:true};}return work;
 }
 let timer,stopped=false;const warming=new Map();
 function warmRegion(region='MX'){if(stopped||!locales[region]||now()-(warming.get(region)||0)<15*60000)return;warming.set(region,now());for(const p of ['ps','switch','xbox','pc'])void get(p,region).catch(()=>{});}
 function start(){if(timer)return;warmRegion('MX');timer=setInterval(()=>warmRegion('MX'),30*60000);timer.unref?.();}
 function close(){stopped=true;clearInterval(timer);snapshots?.close();}
 return {get,warmRegion,start,close};
}
module.exports={createAccessCatalog,psItems,nintendoItems,xboxItems,amazonItems,xboxFreeItems,nintendoFreeItems,psFreeItems,plans};
