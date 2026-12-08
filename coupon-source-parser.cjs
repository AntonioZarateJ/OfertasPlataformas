const {publications}=require('./coupon-publications.cjs');
const all=['pc','xbox','ps','switch'];
const decode=value=>String(value||'').replace(/&(?:#(x[0-9a-f]+|\d+)|([a-z]+));/gi,(match,num,name)=>{if(num){const n=num[0].toLowerCase()==='x'?parseInt(num.slice(1),16):Number(num);return n>0&&n<=0x10ffff?String.fromCodePoint(n):' ';}return ({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',ndash:'–',mdash:'—',rsquo:'’'})[name.toLowerCase()]||match;});
function documentTree(html){
 if(typeof html!=='string'||Buffer.byteLength(html)>2*1024*1024)throw Error('source-size');
 const root={tag:'root',attrs:{},children:[],parent:null},stack=[root],nodes=[];
 const clean=html.replace(/<!--[\s\S]*?-->/g,'').replace(/<(script|style|noscript|svg)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi,'');
 for(const match of clean.matchAll(/<(?:[^>"']|"[^"]*"|'[^']*')*>|[^<]+/g)){
  const token=match[0];if(token[0]!=='<'){if(token.trim())stack.at(-1).children.push(decode(token));continue;}
  const close=token.match(/^<\/([\w-]+)/);if(close){const tag=close[1].toLowerCase();for(let i=stack.length-1;i>0;i--)if(stack[i].tag===tag){stack.length=i;break;}continue;}
  const open=token.match(/^<([\w-]+)/);if(!open)continue;
  const tag=open[1].toLowerCase(),attrs={};for(const a of token.slice(open[0].length).matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g))attrs[a[1].toLowerCase()]=decode(a[2]??a[3]??a[4]??'');
  const node={tag,attrs,children:[],parent:stack.at(-1)};stack.at(-1).children.push(node);nodes.push(node);if(nodes.length>60000)throw Error('source-complexity');if(!/^(?:area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/.test(tag)&&!token.endsWith('/>')){stack.push(node);if(stack.length>120)throw Error('source-depth');}
 }
 return {root,nodes};
}
function text(node,limit=6000){let value='';function visit(n){if(value.length>=limit)return;if(typeof n==='string'){value+=' '+n;return;}if(n.tag==='img')value+=' '+(n.attrs.alt||'');for(const child of n.children)visit(child);}visit(node);return value.replace(/\s+/g,' ').trim().slice(0,limit);}
function descendants(node,predicate){const found=[];function visit(n){if(typeof n==='string')return;if(predicate(n))found.push(n);for(const child of n.children)visit(child);}visit(node);return found;}
const classHas=(node,value)=>(node.attrs.class||'').includes(value);
const validCode=value=>/^[a-zA-Z0-9][a-zA-Z0-9_-]{2,39}$/.test(value||'')&&/[a-z]/i.test(value)&&!/(?:EXAMPLE|YOURCODE|COUPONCODE|XXXX)/i.test(value)&&!['CODE','COUPON','PROMO'].includes(value.toUpperCase());
const percent=value=>{const m=value.match(/(?:^|[^\d.])(?:up\s+to|hasta)?\s*(\d{1,2}(?:[.,]\d+)?|100)\s*%/i),n=m?Number(m[1].replace(',','.')):NaN;return Number.isFinite(n)&&n>0&&n<=100?n:null;};
const cappedDiscount=(value,amount)=>[...String(value||'').matchAll(/(?:up\s+to|hasta)\s*(\d+(?:[.,]\d+)?)\s*%/gi)].some(m=>amount===null||Number(m[1].replace(',','.'))===amount);
function expiry(value){
 const iso=value.match(/(?:expires?|ends?|valid\s+(?:until|till)|vence|finaliza|válido\s+hasta)[^\d]{0,15}(20\d{2})-(\d{2})-(\d{2})/i);if(iso)return iso.slice(1).join('-');
 const month={jan:'01',feb:'02',mar:'03',apr:'04',may:'05',jun:'06',jul:'07',aug:'08',sep:'09',oct:'10',nov:'11',dec:'12',ene:'01',abr:'04',ago:'08',dic:'12'};
 const m=value.match(/(?:expires?|ends?|valid\s+(?:until|till)|vence|finaliza|válido\s+hasta)[^\d]{0,15}(\d{1,2})[ ./-]+([a-z]{3,9})[ ,/-]+(20\d{2})/i);if(m&&month[m[2].slice(0,3).toLowerCase()])return m[3]+'-'+month[m[2].slice(0,3).toLowerCase()]+'-'+m[1].padStart(2,'0');
 const us=value.match(/(?:expires?|ends?|valid\s+(?:until|till))\s*:?\s*([a-z]{3,9})\s+(\d{1,2}),?\s+(20\d{2})/i);if(us&&month[us[1].slice(0,3).toLowerCase()])return us[3]+'-'+month[us[1].slice(0,3).toLowerCase()]+'-'+us[2].padStart(2,'0');
 const eu=value.match(/(?:expires?|ends?|valid\s+(?:until|till)|vence)[^\d]{0,15}(\d{1,2})[./](\d{1,2})[./](20\d{2})/i);return eu?eu[3]+'-'+eu[2].padStart(2,'0')+'-'+eu[1].padStart(2,'0'):null;
}
function blockFor(node){let best=node;for(let p=node.parent;p&&p.tag!=='body';p=p.parent){const content=text(p,5000);if(content.length>4200)break;best=p;if(['article','section'].includes(p.tag)||/c-card|coupon-card|offer-card/.test(p.attrs.class||''))break;}return best;}
function parseCouponSource(html,source,now=Date.now()){
 const {root,nodes}=documentTree(html),body=nodes.find(n=>n.tag==='body')||root,bodyText=text(body,250000),candidates=[];let recognized=false;
 function add(code,context,title='',amount){if(!validCode(code))return;const content=String(context||'').replace(/\s+/g,' ').trim();if(/(?:expired|caducad|vencid)/i.test(content.slice(0,100)))return;const p=amount===undefined?percent(title)||percent(content):amount;candidates.push({code,context:content,title,percent:p,upTo:cappedDiscount(title+' '+content.slice(0,100),p),expiresOn:expiry(content)});}
 if(source.parser==='eneba'){
  const rows=nodes.filter(n=>n.tag==='tr');recognized=/discount code|c[oó]digos? de descuento/i.test(bodyText)&&rows.length>0;
  for(const row of rows){const cells=row.children.filter(n=>typeof n==='object'&&['td','th'].includes(n.tag)),values=cells.map(n=>text(n,300)),code=[values[1],...values].find(v=>validCode(v)&&(/\d/.test(v)||v===v.toUpperCase()));if(!code)continue;const p=values.map(percent).find(v=>v!==null);if(p)add(code,values.join(' · '),values.find(v=>v!==code&&percent(v)===null)||'',p);}
 }else if(source.parser==='kinguin'){
  recognized=/discount codes|% off everything/i.test(bodyText);
  for(const node of nodes.filter(n=>['p','strong','code'].includes(n.tag))){const code=text(node,100);if(!/^[A-Z0-9_-]{3,40}$/.test(code)||!validCode(code))continue;let p=node.parent;for(let i=0;p&&i<3;i++,p=p.parent){const content=text(p,1200);if(content.length>700)break;if(percent(content)&&/off|discount|descuento/i.test(content)){const at=bodyText.indexOf(code);add(code,content+' '+bodyText.slice(at+code.length,at+code.length+450),'Compra seleccionada en Kinguin');break;}}}
 }else if(source.parser==='kinguin-campaign'){
  recognized=/\bextra\s+\d+%|copy code/i.test(bodyText)||nodes.some(n=>/copy code/i.test(n.attrs['aria-label']||''));
  for(const node of nodes){const m=(node.attrs['aria-label']||'').match(/^copy code\s+([\w-]{3,40})$/i);if(!m)continue;add(m[1],text(blockFor(node),4000)+' '+(expiry(bodyText)?' Ends '+expiry(bodyText):''),'Selección de la campaña de Kinguin');}
 }else if(source.parser==='driffle'){
  const banners=nodes.filter(n=>n.tag==='img'&&/\b(?:code|código)\b/i.test(n.attrs.alt||''));recognized=banners.length>0;
  for(const node of banners){const alt=node.attrs.alt,m=alt.match(/(?:code|código)\s+([\w-]{3,40})/i);if(m)add(m[1],alt,'Compras elegibles desde la app de Driffle');}
 }else if(source.parser==='coupossum'){
  const offers=nodes.filter(n=>n.tag==='article'&&classHas(n,'offer'));recognized=offers.length>0||/\b0\s+(?:offers|codes)|no (?:active|current) (?:coupons|codes|offers)/i.test(bodyText);
  for(const node of offers){const button=descendants(node,n=>validCode(n.attrs['data-copy']))[0];if(!button)continue;const title=descendants(node,n=>/^h[1-6]$/.test(n.tag)).map(n=>text(n,160))[0]||'Código reportado en GAMIVO';add(button.attrs['data-copy'],text(node,2500),title);}
 }else if(source.parser==='codencoupons'){
  const buttons=nodes.filter(n=>validCode(n.attrs['data-code'])&&String(n.attrs['data-store']||'').toLowerCase()===source.store.toLowerCase());recognized=buttons.length>0||/0\s+codes|no (?:active|current) (?:coupons|codes)/i.test(bodyText);
  for(const node of buttons)add(node.attrs['data-code'],text(blockFor(node),3500),node.attrs['data-title']||'Código reportado para '+source.store);
 }else if(source.parser==='coupert'){
  const list=nodes.find(n=>n.tag==='section'&&classHas(n,'td_couponList')),offers=list?descendants(list,n=>n.tag==='article'&&classHas(n,'CouponItem_couponItemContainer')):[];recognized=offers.length>0||/no (?:active|current) (?:coupons|codes)/i.test(bodyText);
  for(const node of offers){const code=descendants(node,n=>classHas(n,'CodeButton_code__')).map(n=>text(n,60)).find(validCode),title=descendants(node,n=>classHas(n,'CouponItem_title__')).map(n=>text(n,180))[0];if(code&&title)add(code,text(node,2800),title);}
 }else if(source.parser==='generic'){
  recognized=/coupon|discount code|promo code|código/i.test(bodyText);
  for(const node of nodes){const code=node.attrs['data-code']||node.attrs['data-copy']||node.attrs['data-coupon-code'];if(validCode(code))add(code,text(blockFor(node),2200),node.attrs['data-title']||'Código publicado para '+source.store);}
  for(const m of bodyText.matchAll(/(?:[Dd]iscount|[Pp]romo|[Cc]oupon)\s+code(?:\s+is)?\s*[:–-]?\s*["“']?([A-Z][A-Z0-9_-]{2,39})\b/g)){const at=m.index,context=bodyText.slice(Math.max(0,at-250),at+350);if(validCode(m[1]))add(m[1],context,'Código publicado para '+source.store);}
 }
 if(!recognized)throw Error('source-unreadable');
 const unique=new Map();
 for(const candidate of candidates){const key=candidate.code.toLowerCase();if(unique.has(key))continue;
  const seed=publications.find(c=>c.source===source.url&&c.code.toLowerCase()===key),context=candidate.context,requirement=/\bSMART\b/i.test(candidate.title+' '+context)||seed?.requirement==='paid-membership'?'paid-membership':/first.*(?:app|mobile)|(?:app|mobile).*first/i.test(context)?'first-app-order':/\bapp\b|aplicaci[oó]n/i.test(context)?'app':seed?.requirement;
  const sourceDetails=context.slice(0,260),conditions=[requirement==='paid-membership'?'Requiere SMART, una suscripción de pago.':requirement==='app'?'Promoción para la app.':requirement==='first-app-order'?'Solo primera compra en la app.':'',source.parser==='eneba'?'Abre la tienda desde la publicación de Eneba Hub.':'',source.verification==='community-reported'?'Reportado por terceros; no probado por RadarPlay.':'Publicado por la tienda; no probado en el carrito.', 'Confirma producto, país, exclusiones y cargos en la fuente.'].filter(Boolean).join(' ');
  const expiresOn=candidate.expiresOn||(!seed?.expiresAt?seed?.expiresOn:undefined),expiresAt=candidate.expiresOn?undefined:seed?.expiresAt;
  if(expiresOn&&(!/^20\d{2}-\d{2}-\d{2}$/.test(expiresOn)||!Number.isFinite(Date.parse(expiresOn+'T00:00:00Z'))||new Date(expiresOn+'T00:00:00Z').toISOString().slice(0,10)!==expiresOn))continue;
  const detected=[[/\bxbox\b/i,'xbox'],[/playstation|\bps[345]\b/i,'ps'],[/nintendo|\bswitch\b/i,'switch'],[/\bsteam\b|\bpc\b/i,'pc']].filter(([pattern])=>pattern.test(candidate.title+' '+context)).map(([,platform])=>platform),platforms=seed?.platforms||detected;
  unique.set(key,{id:source.id+'-'+key,store:source.store,code:candidate.code,percent:candidate.percent,title:(candidate.title||'Código publicado para '+source.store).slice(0,140),source:source.url,sourceName:source.name,storeUrl:source.storeUrl,platform:platforms.length===1?platforms[0]:'all',platforms,...(!platforms.length?{platformUnknown:true}:{}),conditions,sourceDetails,checkedAt:new Date(now).toISOString(),region:null,productIds:[],eligibility:'conditional',verification:source.verification,reviewDays:source.verification==='community-reported'?3:7,automatic:true,...(expiresOn?{expiresOn}:{}),...(expiresAt?{expiresAt}:{}),...(seed?.regions?{regions:seed.regions}:{}),...(requirement?{requirement}:{}),...(candidate.upTo?{upTo:true}:{})});
 }
 if(!unique.size&&!/\b0\s+(?:offers|codes)|no (?:active|current) (?:coupons|codes|offers)/i.test(bodyText))throw Error('source-unreadable');
 return [...unique.values()].slice(0,40);
}
const grouped=[...new Set(publications.map(c=>c.source))].map((url,i)=>{const rows=publications.filter(c=>c.source===url),sample=rows[0],parser=url.includes('eneba.com/hub/')?'eneba':url.includes('kinguin.net/campaign/')?'kinguin':url.includes('campaigns.kinguin.net')?'kinguin-campaign':url==='https://driffle.com/'?'driffle':url.includes('coupossum.com')?'coupossum':url.includes('codencoupons.com')?'codencoupons':url.includes('coupert.me')?'coupert':'generic';return {id:'public-'+i,url,store:sample.store,name:sample.sourceName||sample.store,storeUrl:sample.storeUrl,verification:sample.verification,platforms:[...new Set(rows.flatMap(c=>c.platforms||all))],parser,seeds:rows};});
module.exports={parseCouponSource,couponSources:grouped,documentTree,text,expiry,cappedDiscount};
