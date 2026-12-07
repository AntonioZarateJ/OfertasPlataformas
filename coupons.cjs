const {currencies}=require('./commerce-rules.cjs');
function readCoupons(env=process.env,now=Date.now()){
 let rows;try{rows=JSON.parse(env.RADAR_COUPONS_JSON||'[]');}catch{return [];}if(!Array.isArray(rows))return [];
 return rows.slice(0,100).filter(c=>{
  try{const source=new URL(c.source);return /^[a-zA-Z0-9_-]{1,40}$/.test(c.code)&&typeof c.store==='string'&&c.store.length<=100&&['tested','merchant-published'].includes(c.verification)&&source.protocol==='https:'&&!source.username&&!source.password&&Number.isFinite(Date.parse(c.checkedAt))&&Date.parse(c.checkedAt)<=now&&Date.parse(c.checkedAt)>=now-7*86400000&&(Date.parse(c.expiresAt)>now||c.noExpiry===true&&!c.expiresAt&&Date.parse(c.checkedAt)>=now-86400000)&&['pc','xbox','ps','switch'].includes(c.platform)&&Object.keys(currencies).includes(c.region)&&c.currency===currencies[c.region]&&Array.isArray(c.productIds)&&c.productIds.length>0&&c.productIds.length<=1000&&c.productIds.every(id=>typeof id==='string'&&id.length>0&&id.length<=240)&&Number.isFinite(c.percent)&&c.percent>0&&c.percent<=100&&typeof c.conditions==='string'&&c.conditions.length>0&&c.conditions.length<=500;}catch{return false;}
 }).map(c=>({code:c.code,store:c.store,platform:c.platform,region:c.region,currency:c.currency,productIds:c.productIds,percent:c.percent,checkedAt:c.checkedAt,expiresAt:c.expiresAt||null,verification:c.verification,conditions:c.conditions.slice(0,500),source:c.source,...(Number.isFinite(c.minimum)&&c.minimum>=0?{minimum:c.minimum}:{}),...(Number.isFinite(c.subtotal)&&c.subtotal>=0&&Number.isFinite(c.basePrice)&&c.basePrice>c.subtotal?{subtotal:c.subtotal,basePrice:c.basePrice}:{})}));
}
function applyCoupon(q,platform,region,coupons){
 const found=coupons.filter(c=>c.platform===platform&&c.region===region&&c.currency===q.currency&&c.store.toLowerCase()===String(q.store).toLowerCase()&&c.productIds.includes(String(q.id))&&(!Number.isFinite(c.basePrice)||c.basePrice===q.price)&&(!Number.isFinite(c.minimum)||q.price>=c.minimum));
 const coupon=found.sort((a,b)=>b.percent-a.percent)[0];if(!coupon||!Number.isFinite(q.price)||q.price<0)return q;
 const decimals=q.currency==='JPY'?0:2,amount=coupon.basePrice===q.price&&Number.isFinite(coupon.subtotal)?coupon.subtotal:Math.round(q.price*(1-coupon.percent/100)*10**decimals)/10**decimals;
 return {...q,coupon:{code:coupon.code,percent:coupon.percent,subtotal:amount,currency:q.currency,conditions:coupon.conditions,expiresAt:coupon.expiresAt,checkedAt:coupon.checkedAt,verification:coupon.verification,source:coupon.source},comparisonPrice:amount};
}
module.exports={readCoupons,applyCoupon};
