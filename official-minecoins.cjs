const {currencies}=require('./commerce-rules.cjs');
const locale={MX:'es-mx',US:'en-us',ES:'es-es',GB:'en-gb',BR:'pt-br',JP:'ja-jp'};
function coinProducts(config){return [...config.matchAll(/'([A-Z0-9]{12})':\s*\{\s*'productName':\s*'Coin_(\d+)'/g)].map(m=>({id:m[1],amount:Number(m[2])})).filter(p=>[320,1020,1720,3500,8800].includes(p.amount));}
function officialMinecoins(data,products,region,now=Date.now()){
 const rows=[];for(const p of data.Products||[]){const pack=products.find(v=>v.id===p.ProductId);if(!pack)continue;
  for(const d of p.DisplaySkuAvailabilities||[]){if(d.Sku?.Properties?.IsTrial||d.Sku?.Properties?.IsPreOrder)continue;
   for(const a of d.Availabilities||[]){const price=a.OrderManagementData?.Price,c=a.Conditions||{};
    if(!a.Actions?.includes('Purchase')||!a.Markets?.includes(region)||price?.CurrencyCode!==currencies[region]||!Number.isFinite(price.ListPrice)||price.ListPrice<=0||c.RequiredEntitlements?.length||c.UserEligibilityRule||c.StartDate&&Date.parse(c.StartDate)>now||c.EndDate&&Date.parse(c.EndDate)<=now)continue;
    rows.push({id:'minecoins-'+p.ProductId,title:'Minecraft '+pack.amount+' Minecoins',brand:'minecraft',department:'gaming',type:'ingame',store:'Microsoft Store',kind:'official',price:price.ListPrice,currency:price.CurrencyCode,units:pack.amount+' Minecoins',faceValue:null,faceCurrency:'',duration:'',tier:'',platformScope:'Bedrock',redemption:'standard',delivery:'account',region,checkedAt:now,url:'https://www.minecraft.net/'+locale[region]+'/marketplace/buy-minecoins',image:((p.LocalizedProperties?.[0]?.Images||[]).find(i=>/^https:|^\/\//.test(i.Uri||''))?.Uri||'').replace(/^\/\//,'https://'),activation:region,requirements:'Compra oficial para la cuenta Microsoft utilizada en Minecraft Bedrock. El saldo se comparte entre Windows, Xbox y móviles compatibles; Nintendo mantiene un saldo separado. No corresponde a los Tokens de PlayStation.'});break;
   }if(rows.some(q=>q.id==='minecoins-'+p.ProductId))break;
  }
 }return rows;
}
async function loadOfficialMinecoins(read,region,now){const products=coinProducts(await read('https://www.minecraft.net/webui/config.js'));if(!products.length)throw Error('Packs oficiales no reconocidos');return officialMinecoins(await read('https://displaycatalog.mp.microsoft.com/v7.0/products?'+new URLSearchParams({bigIds:products.map(q=>q.id).join(','),market:region,languages:locale[region]}),true),products,region,now);}
module.exports={coinProducts,officialMinecoins,loadOfficialMinecoins};
