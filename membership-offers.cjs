const {embedded}=require('./console-sources.cjs');
const {text}=require('./current-news.cjs');
const {BoundedCache}=require('./bounded-cache.cjs');
const regions={MX:{name:'México',currency:'MXN',locale:'es-mx'},US:{name:'Estados Unidos',currency:'USD',locale:'en-us'},ES:{name:'España',currency:'EUR',locale:'es-es'},GB:{name:'Reino Unido',currency:'GBP',locale:'en-gb'},BR:{name:'Brasil',currency:'BRL',locale:'pt-br'},JP:{name:'Japón',currency:'JPY',locale:'ja-jp'}};
const planIds={pc:['gp-pc'],xbox:['gp-essential','gp-premium','gp-ultimate'],ps:['ps-essential','ps-extra','ps-deluxe'],switch:['nso','nso-expansion','nso-family','nso-expansion-family']};
const xboxIds={CFQ7TTC0KGQ8:['gp-pc','pc','PC Game Pass'],CFQ7TTC0K5DJ:['gp-essential','xbox','Essential'],CFQ7TTC0P85B:['gp-premium','xbox','Premium'],CFQ7TTC0KHS0:['gp-ultimate','xbox','Ultimate']};
function money(value,region){const parts=new Intl.NumberFormat(regions[region].locale).formatToParts(1234.5),group=parts.find(p=>p.type==='group')?.value,decimal=parts.find(p=>p.type==='decimal')?.value;let s=String(value||'');if(group)s=s.split(group).join('');if(decimal)s=s.replace(decimal,'.');s=s.replace(/[^0-9.]/g,'');return s?Number(s):NaN;}
function offer(fields,region,now){return {region,currency:regions[region].currency,checkedAt:now,kind:'official',eligibility:'all',...fields};}
function xboxPrices(data,region,now){return (data.Products||[]).flatMap(p=>{
 const info=xboxIds[p.ProductId];if(!info)return [];const [planId,platform,name]=info,rows=[];
 for(const d of [...(p.DisplaySkuAvailabilities||[])].sort((a,b)=>(a.Sku?.Properties?.SkuDisplayRank??999)-(b.Sku?.Properties?.SkuDisplayRank??999))){const s=d.Sku,period=s?.RecurrencePolicy?.Duration,initial=s?.RecurrencePolicy?.InitialDuration;
  if(s?.SkuType!=='Full'||s.Properties?.IsTrial||s.Properties?.IsSubscriptionHidden||!Number.isFinite(s.Properties?.SkuDisplayRank)||period?.UnitType!=='Month'||period.Units!==1||initial?.UnitType!=='Month'||initial.Units!==1)continue;
  for(const a of d.Availabilities||[]){const price=a.OrderManagementData?.Price,c=a.Conditions||{};
   if(!a.Actions?.includes('Purchase')||!a.Markets?.includes(region)||price?.CurrencyCode!==regions[region].currency||!Number.isFinite(price.ListPrice)||price.ListPrice<=0||c.RequiredEntitlements?.length||c.UserEligibilityRule||c.StartDate&&Date.parse(c.StartDate)>now||c.EndDate&&Date.parse(c.EndDate)<now||price.PriceTags?.length)continue;
   rows.push(offer({planId,platform,name,months:1,price:price.ListPrice,renewalPrice:Number.isFinite(price.RecurrencePrice)?price.RecurrencePrice:null,renewal:'Automática hasta cancelar; confirma la renovación en la tienda.',requirements:'Cuenta Microsoft de la región indicada. Puede requerir un medio de pago.',accounts:1,url:'https://www.xbox.com/'+regions[region].locale+'/games/store/_/'+p.ProductId,source:'Xbox / Microsoft Store'},region,now));
  }
 }return rows.slice(0,1);
});}
function xboxCards(data,region,now){const ids={MX:'CFQ7TTC0K61P',US:'CFQ7TTC0K63H'},rows=[];for(const p of data.Products||[]){if(p.ProductId!==ids[region])continue;for(const d of p.DisplaySkuAvailabilities||[]){const s=d.Sku,title=s?.LocalizedProperties?.[0]?.SkuTitle||'',faceValue=money(title,region);if(!/^[A-Z0-9]{4}$/.test(s?.SkuId||'')||!Number.isFinite(faceValue)||faceValue<=0)continue;for(const a of d.Availabilities||[]){const price=a.OrderManagementData?.Price,c=a.Conditions||{};if(!a.Actions?.includes('Purchase')||!a.Markets?.includes(region)||price?.CurrencyCode!==regions[region].currency||!Number.isFinite(price.ListPrice)||price.ListPrice<=0||c.RequiredEntitlements?.length||c.UserEligibilityRule||c.StartDate&&Date.parse(c.StartDate)>now||c.EndDate&&Date.parse(c.EndDate)<now)continue;
 rows.push(offer({id:p.ProductId+'-'+s.SkuId,platform:'xbox',type:'giftcard',title:'Tarjeta regalo digital Xbox',price:price.ListPrice,faceValue,store:'Microsoft Store',source:'Xbox / Microsoft Store',url:'https://www.microsoft.com/'+regions[region].locale+'/p/xbox-gift-card-digital-code/'+p.ProductId.toLowerCase()+'/'+s.SkuId,image:'',requirements:'Código digital para una cuenta Microsoft de la región indicada. Comprueba el país de canje; no es una suscripción a Game Pass.'},region,now));break;
 }}}return rows;}
function psPrices(html,region,now){const rows=[],seen=new Set();for(const [,raw]of html.matchAll(/data-product-info="([^"]+)"/g)){let data;try{data=JSON.parse(text(raw));}catch{continue;}
 for(const p of [data,...(data.skus||[])]){
  const m=String(p.name||'').match(/PlayStation\s*Plus\s+(Essential|Extra|Deluxe|Premium).*?(\d+)\s*(?:mes|month|mois|monat|m[eê]s)/i),product=String(p.productId||'');
  if(!m||p.productType!=='SUBSCRIPTION'||p.priceCurrency!==regions[region].currency||!Number.isFinite(p.price)||p.price<=0||!/^[-A-Z0-9_]{10,100}$/.test(product))continue;
  const planId='ps-'+(/deluxe|premium/i.test(m[1])?'deluxe':m[1].toLowerCase()),months=Number(m[2]),key=planId+'|'+months;if(![1,3,12].includes(months)||seen.has(key))continue;seen.add(key);
  rows.push(offer({planId,platform:'ps',name:m[1],months,price:p.price,accounts:1,renewalPrice:null,renewal:'Suscripción recurrente hasta cancelar; renovación al precio vigente.',requirements:'Cuenta PlayStation de la región indicada. Impuestos y condiciones se confirman al pagar.',url:'https://store.playstation.com/'+regions[region].locale+'/product/'+product,source:'PlayStation Plus'},region,now));
 }}return rows;}
function nintendoPrices(html,region,now){const data=embedded(html,'id="__NEXT_DATA__"')?.props?.pageProps?.page?.membershipTableData,rows=[];
 for(const [group,family]of [['individualTableHeader',false],['familyTableHeader',true]])for(const section of data?.[group]||[])for(const p of section.modules||[]){
  const label=text(p.cta?.label),currency=regions[region].currency;if(!label.includes(currency)||!/(?:al a[nñ]o|per year|annually|\/\s*year|por ano|anual)/i.test(label))continue;const price=money(label,region),expansion=/expansi|expansion/i.test(p.heading||'');if(!Number.isFinite(price)||price<=0)continue;
  rows.push(offer({planId:(expansion?'nso-expansion':'nso')+(family?'-family':''),platform:'switch',name:(family?'Familiar':'Individual')+(expansion?' + Expansión':''),months:12,price,accounts:family?8:1,renewalPrice:null,renewal:'Comprueba la renovación automática al elegir el plan.',requirements:family?'Grupo familiar Nintendo de hasta 8 cuentas; no son 8 copias independientes.':'Cuenta Nintendo de la región indicada. GameCube requiere Nintendo Switch 2.',url:'https://www.nintendo.com/'+regions[region].locale+'/online/compare-memberships/',source:'Nintendo Switch Online'},region,now));
 }return rows;}
function steamCards(html,region,now){const rows=[];for(const [,block]of html.matchAll(/<div class="giftcard_selection">([\s\S]*?)<\/a>/g)){
 const image=block.match(/src="(https:[^"]*\/digitalgiftcards\/giftcardimage\?[^"]+)"/)?.[1];if(!image)continue;let country;try{country=new URL(image.replace(/&amp;/g,'&')).searchParams.get('cc');}catch{continue;}if(country?.toUpperCase()!==region)continue;
 const label=text(block.match(/class="giftcard_text">([\s\S]*?)<\/div>/)?.[1]),price=money(label,region);if(!Number.isFinite(price)||price<=0)continue;
 rows.push(offer({id:'steam-'+region+'-'+price,platform:'pc',title:'Tarjeta regalo digital Steam',type:'giftcard',price,faceValue:price,store:'Steam',image:image.replace(/&amp;/g,'&'),url:'https://store.steampowered.com/digitalgiftcards/selectgiftcard/?cc='+region.toLowerCase()+'&l=spanish',requirements:'Regalo digital para otra cuenta de Steam. Consulta la elegibilidad del destinatario y la conversión de su moneda; no equivale a una recarga directa de tu propia cartera.',source:'Steam'},region,now));
 }return rows;}
function directories(region){const r=regions[region];return [
 {platform:'pc',name:'Saldo Steam',url:'https://store.steampowered.com/digitalgiftcards/?cc='+region.toLowerCase()+'&l=spanish',requirements:'Distingue un regalo digital para un amigo de una tarjeta para canjear en tu cartera.'},
 {platform:'xbox',name:'Saldo Xbox / Microsoft',url:'https://www.xbox.com/'+r.locale+'/redeem',requirements:'Comprueba país, moneda y elegibilidad del código para tu cuenta Microsoft.'},
 {platform:'ps',name:'Saldo PlayStation Store',url:'https://www.playstation.com/'+r.locale+'/playstation-gift-cards/',requirements:'La región del cupón debe coincidir con la de tu cuenta PlayStation.'},
 {platform:'switch',name:'Saldo Nintendo eShop',url:'https://es-americas-support.nintendo.com/app/answers/detail/a_id/22408',requirements:'Comprueba el país y la moneda del código antes de comprar; saldo y suscripción son productos distintos.'}
 ];}
function createMembershipOffers(fetchImpl,{now=Date.now}={}){
 const cache=new BoundedCache({maxEntries:6,maxBytes:3*1024*1024}),pending=new Map();
 async function read(url,json=false){const r=await fetchImpl(url,{signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error('Fuente no disponible');return json?r.json():r.text();}
 async function load(region,old){const r=regions[region],checkedAt=now(),jobs=[
  ['Xbox / Microsoft Store',async()=>{const data=await read('https://displaycatalog.mp.microsoft.com/v7.0/products?'+new URLSearchParams({bigIds:[...Object.keys(xboxIds),...region==='MX'?['CFQ7TTC0K61P']:region==='US'?['CFQ7TTC0K63H']:[]].join(','),market:region,languages:r.locale}),true);return {plans:xboxPrices(data,region,checkedAt),cards:xboxCards(data,region,checkedAt)};}],
  ['PlayStation Plus',async()=>({plans:psPrices(await read('https://www.playstation.com/'+r.locale+'/ps-plus/'),region,checkedAt)})],
  ['Nintendo Switch Online',async()=>({plans:nintendoPrices(await read('https://www.nintendo.com/'+(region==='US'?'us':r.locale)+'/online/compare-memberships/'),region,checkedAt)})],
  ['Steam',async()=>({cards:steamCards(await read('https://store.steampowered.com/digitalgiftcards/selectgiftcard/?cc='+region.toLowerCase()+'&l=spanish'),region,checkedAt)})]
 ];const result=await Promise.allSettled(jobs.map(async([,run])=>{const d=await run();if(!(d.plans?.length||d.cards?.length))throw Error('Sin importes regionales confirmados');return d;}));const plans=[],cards=[],sources=[];
 result.forEach((q,i)=>{const source=jobs[i][0];sources.push({name:source,status:q.status==='fulfilled'?'ok':'unavailable'});if(q.status==='fulfilled'){plans.push(...q.value.plans||[]);cards.push(...q.value.cards||[]);}else{for(const target of ['plans','cards'])for(const item of old?.[target]||[])if(item.source===source&&checkedAt-item.checkedAt<24*3600000)(target==='plans'?plans:cards).push({...item,stale:true});}});
 return {region,currency:r.currency,checkedAt,plans,cards,sources,directories:directories(region)};}
 return {get(region){if(!regions[region])throw new TypeError('Región inválida');const hit=cache.get(region);if(hit&&now()-hit.checkedAt<(hit.sources.every(s=>s.status==='ok')?6*3600000:300000))return Promise.resolve(hit);if(pending.has(region))return pending.get(region);const work=load(region,hit).then(data=>{cache.set(region,data);return data;}).finally(()=>pending.delete(region));pending.set(region,work);return work;}};
}
module.exports={createMembershipOffers,xboxPrices,xboxCards,psPrices,nintendoPrices,steamCards,regions,planIds};
