const fs=require('node:fs/promises');
const path=require('node:path');
const {createHash}=require('node:crypto');
const pages=['/','/suscripciones','/calendario','/novedades','/tiendas','/cupones','/radar-mexico','/como-comparamos','/privacidad'];
const assets=['/assets/js/catalog-explorer.js','/assets/js/membership-shop.js','/assets/js/current-news.js','/assets/js/coupon-directory.js','/assets/js/navigation.js','/assets/js/external-links.js','/assets/js/console-comparison.js','/assets/js/news-calendar.js','/assets/css/commerce.css','/assets/css/news.css'];
const hash=body=>createHash('sha256').update(body.toString('utf8').replace(/\r\n/g,'\n')).digest('hex');
async function verifyPublication(base,{fetchImpl=fetch,root=path.resolve(__dirname,'..')}={}){
 const origin=new URL(base);if(!['http:','https:'].includes(origin.protocol)||origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash)throw Error('Indica solo el origen público, sin credenciales, ruta ni parámetros.');
 const results=[];
 async function check(route,verify){const start=performance.now();try{const response=await fetchImpl(new URL(route,origin),{redirect:'manual',signal:AbortSignal.timeout(15000),headers:{'User-Agent':'RadarPlay-Release-Check/1.0'}}),body=Buffer.from(await response.arrayBuffer());results.push({route,status:response.status,ok:await verify(response,body),ms:Math.round(performance.now()-start)});}catch(error){results.push({route,ok:false,error:error.name,ms:Math.round(performance.now()-start)});}}
 for(const route of pages)await check(route,(r,b)=>r.status===200&&/text\/html/i.test(r.headers.get('content-type')||'')&&/<title>[^<]*RadarPlay/i.test(b.toString())&&/content-security-policy/i.test([...r.headers.keys()].join(' ')));
 for(const route of assets){const expected=hash(await fs.readFile(path.join(root,route)));await check(route,(r,b)=>r.status===200&&hash(b)===expected);}
 await check('/sitemap.xml',(r,b)=>r.status===200&&['/novedades','/suscripciones','/calendario','/tiendas','/cupones'].every(route=>b.toString().includes(route+'</loc>')));
 for(const route of ['/.data/catalog.sqlite','/.env','/server.cjs'])await check(route,r=>r.status===404);
 return {base:origin.origin,checkedAt:new Date().toISOString(),ok:results.every(r=>r.ok),results};
}
if(require.main===module)verifyPublication(process.argv[2]||'http://localhost:3000').then(report=>{console.table(report.results);console.log(report.ok?'Publicación verificada: páginas, versión de archivos y rutas privadas correctas.':'Publicación pendiente: revisa las filas con ok=false.');process.exitCode=report.ok?0:1;}).catch(error=>{console.error(error.message);process.exitCode=1;});
module.exports={verifyPublication};
