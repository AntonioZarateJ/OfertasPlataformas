const {publicFetch}=require('./public-fetch.cjs');
const {amount:regionalAmount,currencyMarks}=require('./steam-catalog.cjs');
const {enrichSteamArtwork,steamProductArtwork}=require('./steam-artwork.cjs');
const currencies={MX:'MXN',US:'USD',ES:'EUR',GB:'GBP',BR:'BRL',JP:'JPY'};
function text(html){return html.replace(/<[^>]*>/g,' ').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim();}
function purchaseBlocks(html){
 const blocks=[];const starts=/<div\b[^>]*class="[^"]*\bgame_area_purchase_game_wrapper\b[^"]*"[^>]*>/g;let match;
 while((match=starts.exec(html))){
  const tags=/<\/?div\b[^>]*>/g;tags.lastIndex=match.index;let depth=0,tag;
  while((tag=tags.exec(html))){depth+=tag[0].startsWith('</')?-1:1;if(!depth){blocks.push(html.slice(match.index,tags.lastIndex));starts.lastIndex=tags.lastIndex;break;}}
 }
 return blocks;
}
function steamIncludedItems(block){return [...new Set([...block.matchAll(/<a\b[^>]*href="https?:\/\/store\.steampowered\.com\/app\/\d+[^"]*"[^>]*>([\s\S]*?)<\/a>/gi)].map(m=>text(m[1])).filter(name=>name&&name.length<180))].slice(0,20);}
function steamEditions(data,html,appid,region){
 const currency=currencies[region],quote=data.price_overview||(data.is_free?{currency,final:0,initial:0,discount_percent:0}:null);
 if(quote?.currency!==currency)return [];
 const editions=[{id:String(appid),title:data.name,genres:Array.isArray(data.genres)?data.genres:[],price:quote.final/100,regular:quote.initial/100,discount:quote.discount_percent||0,image:data.header_image||'',currency,edition:'PC · Steam',store:'Steam',kind:'official',variantType:data.type==='dlc'?'addon':'base',productType:data.type==='dlc'?'addon':'game',requiresBaseGame:data.type==='dlc',selected:true,url:'https://store.steampowered.com/app/'+appid+'/'}];
 for(const block of purchaseBlocks(html)){
  const title=text(block.match(/<h[12]\b[^>]*>([\s\S]*?)<\/h[12]>/i)?.[1]||'').replace(/^(comprar|buy)\s+/i,'').replace(/[«»]/g,'').replace(/\s+LOTE\s*\(\?\)/g,'');
  const amount=Number(block.match(/data-price-final="(\d+)"/)?.[1]);
  const bundle=block.match(/data-ds-bundleid="(\d+)"/)?.[1]||block.match(/(?:addBundleToCart\(\s*|store\.steampowered\.com\/bundle\/)(\d+)/)?.[1],sub=block.match(/name="subid"\s+value="(\d+)"/)?.[1]||block.match(/store\.steampowered\.com\/sub\/(\d+)/)?.[1];
  if(!title||!Number.isFinite(amount)||!bundle&&!sub)continue;
  const visiblePrice=text(block.match(/class="discount_final_price"[^>]*>([^<]+)</)?.[1]||'');
  if(visiblePrice&&!currencyMarks[region].test(visiblePrice))continue;

  if(!title.toLowerCase().includes(data.name.toLowerCase())||/demo|soundtrack|banda sonora/i.test(title))continue;
  const url='https://store.steampowered.com/'+(bundle?'bundle/':'sub/')+(bundle||sub)+'/';
  if(title.toLowerCase()===data.name.toLowerCase())continue;
  const artwork=steamProductArtwork(block,(bundle?'bundle:':'sub:')+(bundle||sub));
  const image=artwork[0]||'';
  const discount=Number(block.match(/data-discount="(\d+)"/)?.[1])||0;
  const includedItems=steamIncludedItems(block);
  const regularText=block.match(/class="discount_original_price"[^>]*>([^<]+)</)?.[1];
  const regular=regularText?regionalAmount(regularText,region):amount/100;
  editions.push({id:(bundle?'bundle:':'sub:')+(bundle||sub),title,price:amount/100,regular:Number.isFinite(regular)?regular:amount/100,discount,image,currency,includedItems,edition:bundle?'PC · Paquete de Steam':'PC · Edición de Steam',store:'Steam',kind:'official',variantType:bundle?'bundle':'edition',selected:false,url});
 }
 return editions;
}
async function loadSteamEditions(appid,region,fetchImpl=publicFetch,addOnOffset=0,includeAddOns=true){
 const [api,store]=await Promise.allSettled([
  fetchImpl(`https://store.steampowered.com/api/appdetails?appids=${appid}&cc=${region.toLowerCase()}&filters=basic,packages,price_overview,dlc,genres`,{signal:AbortSignal.timeout(6500)}).then(r=>{if(!r.ok)throw Error('Steam no disponible');return r.json();}),
  fetchImpl(`https://store.steampowered.com/app/${appid}/?cc=${region.toLowerCase()}&l=spanish`,{headers:{Cookie:'birthtime=946684801; wants_mature_content=1'},signal:AbortSignal.timeout(6500)}).then(r=>r.ok?r.text():'')
 ]);
 const data=api.status==='fulfilled'&&api.value[appid]?.success?api.value[appid].data:null;
 if(!data)throw Error('Ficha no disponible');
 const editions=steamEditions(data,store.status==='fulfilled'?store.value:'',appid,region);
 const artworkPromise=enrichSteamArtwork(editions,region,fetchImpl);
 const addOns=[];
 const allDlc=(Array.isArray(data.dlc)?data.dlc:[]).filter(id=>Number.isSafeInteger(id)&&id>0);
 const dlc=includeAddOns?allDlc.slice(addOnOffset,addOnOffset+6):[];
 for(let index=0;index<dlc.length;index+=3){
  const group=await Promise.allSettled(dlc.slice(index,index+3).map(async id=>{
   const response=await fetchImpl(`https://store.steampowered.com/api/appdetails?appids=${id}&cc=${region.toLowerCase()}&filters=basic,price_overview`,{signal:AbortSignal.timeout(4000)});
   if(!response.ok)return null;
   const info=(await response.json())[id];const extra=info?.success?info.data:null;
   if(extra?.type!=='dlc'||extra.fullgame?.appid&&String(extra.fullgame.appid)!==String(appid))return null;
   const price=extra.price_overview;
   if(!price||price.currency!==currencies[region])return null;
   return {id:String(id),title:extra.name,image:extra.header_image||'',price:price.final/100,regular:price.initial/100,
    discount:price.discount_percent||0,currency:price.currency,store:'Steam',kind:'official',productType:'addon',requiresBaseGame:true,
    edition:'PC · Complemento',url:'https://store.steampowered.com/app/'+id+'/'};
  }));
  addOns.push(...group.filter(result=>result.status==='fulfilled'&&result.value).map(result=>result.value));
 }
 await artworkPromise;
 return {editions,addOns,
  linkedDlcIds:allDlc.map(String),addOnsNext:includeAddOns&&addOnOffset+6<allDlc.length?addOnOffset+6:null,image:data.header_image||'',coverage:store.status==='fulfilled'?'Precios públicos de Steam para la región seleccionada. Los paquetes pueden variar según los juegos que ya poseas.':'No se pudieron confirmar todos los paquetes de Steam en esta consulta.'};
}
module.exports={purchaseBlocks,steamEditions,loadSteamEditions,steamIncludedItems};
