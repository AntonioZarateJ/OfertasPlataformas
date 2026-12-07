const {events}=require('./news-data.cjs');
const {radarCalendarDay,radarDayMs}=require('./assets/js/radar-calendar.js');
const platforms=['pc','xbox','ps','switch'];
function homeShowcase(now=new Date(),announcements=events){
 const today=radarCalendarDay(now),through=today+90*radarDayMs,cutoff=today-21*radarDayMs,groups=new Map();
 for(const e of announcements){
  if(e.kind!=='release'||typeof e.title!=='string'||!e.title.trim()||!/^\d{4}-\d{2}-\d{2}$/.test(e.start||''))continue;
  const date=Date.parse(e.start);if(!Number.isFinite(date)||new Date(date).toISOString().slice(0,10)!==e.start||date<cutoff||date>through)continue;
  let image,url;try{image=new URL(e.image);url=new URL(e.url);if(image.protocol!=='https:'||url.protocol!=='https:'||image.username||image.password||url.username||url.password)continue;}catch{continue;}
  const supported=(e.platforms||[]).filter(p=>platforms.includes(p));if(!supported.length)continue;
  const key=e.title.trim().toLocaleLowerCase('es-MX')+'|'+e.start,old=groups.get(key);
  if(old){old.platforms=[...new Set([...old.platforms,...supported])];continue;}
  groups.set(key,{title:e.title.trim().slice(0,200),start:e.start,platforms:supported,image:image.href,source:String(e.source||url.hostname).slice(0,100),href:'/calendario?dia='+e.start});
 }
 const all=[...groups.values()],pick=rows=>{const selected=new Map();for(const p of platforms)for(const row of rows.filter(r=>r.platforms.includes(p)).slice(0,4))selected.set(row.title+'|'+row.start,row);return [...selected.values()];};
 return {today:new Date(today).toISOString().slice(0,10),through:new Date(through).toISOString().slice(0,10),upcoming:pick(all.filter(e=>Date.parse(e.start)>today).sort((a,b)=>a.start.localeCompare(b.start))),recent:pick(all.filter(e=>Date.parse(e.start)<=today).sort((a,b)=>b.start.localeCompare(a.start))),scope:'Fechas anunciadas por las fuentes de la agenda; pueden cambiar.'};
}
module.exports={homeShowcase};
