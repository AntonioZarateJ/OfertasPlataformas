const {normalize}=require('./giftcard-sources.cjs');
const {brands}=require('./assets/js/giftcards-model.js');

const mexicoCards={amazon:'amazon',apple:'app-store-and-itunes',battlenet:'battle-net',
 bodegaaurrera:'cashi-bodega-aurrera',chedraui:'chedraui',cinemex:'cinemex',coppel:'coppel',
 deezer:'deezer',fortnite:'fortnite',gandhi:'librerias-gandhi',google:'google-play',hm:'h-and-m',
 innovasport:'innovasport',liverpool:'liverpool',netflix:'netflix',nintendo:'nintendo',
 playstation:'playstation',primevideo:'amazon-prime-video',riot:'riot-access',roblox:'roblox',
 samsclub:'cashi-sam-s-club',soriana:'soriana',starbucks:'starbucks',steam:'steam',
 uber:'uber',vix:'vix',walmart:'walmart',xbox:'xbox'};

const disabled=tag=>/\sdisabled(?=[\s=>/])/i.test(tag.replace(/="[^"]*"|='[^']*'/g,''))||/\saria-disabled="true"/i.test(tag);

async function loadMexicoCard(read,brand,now){
 const slug=mexicoCards[brand];
 if(!Object.hasOwn(mexicoCards,brand))return [];
 const url='https://buygiftcards.cc/es/gift-cards/'+slug+'?country=mx';
 const html=await read(url);
 const product=[...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)]
  .map(match=>{try{return JSON.parse(match[1]);}catch{return null;}}).find(row=>row?.['@type']==='Product');
 const order=html.split('aria-label="Pedido">')[1]?.split('Agregar al carrito')[0];
 const checkout=order?.match(/<button\b[^>]*>/g)?.at(-1);
 if(!checkout||disabled(checkout)||product?.offers?.priceCurrency!=='USD'||product.offers.availability!=='https://schema.org/InStock'||!html.includes('Agregar al carrito'))return [];
 const country=order.match(/aria-label="País de uso: ([^"]+)"/)?.[1];
 const localUse=/^<p title="(?:Funciona|Válid[ao]|Canjeable)[^"]*\ben México(?:[ .]|")/i.test(order);
 if(country?country!=='México':!localUse)return [];
 const cover=html.split('aria-label="Pedido">')[0].match(/<img src="(\/logos\/(?:x\/)?[a-z0-9-]+\.(?:png|svg|webp))"/i)?.[1];
 const image=cover?'https://buygiftcards.cc'+cover:'';
 const minimum=Number(html.match(/Los pedidos comienzan en \$([\d,.]+)/i)?.[1]?.replace(/\.$/,'').replaceAll(',',''))||null;
 const rows=[];
 for(const [,option] of order.matchAll(/<label\b[^>]*>(.*?)<\/label>/gs)){
  const input=option.match(/<input\b[^>]*\bname="face"[^>]*>/i)?.[0];
  if(!input||disabled(input)||/Agotado/i.test(option))continue;
  const quote=option.match(/>([\d,]+(?:\.\d{1,2})?)\s+MXN<.*?class="text-subtle">\$([\d,]+(?:\.\d{1,2})?)</s);
  if(!quote)continue;
  const amount=Number(quote[1].replaceAll(',',''));
  const row=normalize({id:slug+'-'+amount,title:brands[brand][0]+' Gift Card '+amount+' MXN México'+(slug.startsWith('cashi-')?' Cashi Voucher':''),
   store:'BuyGiftCards',price:Number(quote[2].replaceAll(',','')),currency:'USD',url,image,
   regionName:'México',payment:'Criptomonedas',minimumOrder:minimum},'MX',now);
  if(row?.brand===brand&&row.type==='giftcard')rows.push(row);
 }
 return rows;
}
module.exports={mexicoCards,loadMexicoCard};
