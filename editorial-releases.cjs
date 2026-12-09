const months=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const text=s=>String(s||'').replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&#(?:39|039);/g,"'").replace(/&quot;/g,'"').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim();
function reportedDate(value){
 const raw=text(value),exact=/^(\d{1,2})\/(\d{1,2})\/(20\d{2})$/.exec(raw);
 if(exact){const [,d,m,y]=exact,start=y+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0');if(!Number.isFinite(Date.parse(start))||new Date(start).toISOString().slice(0,10)!==start)return null;if(Number(m)===12&&Number(d)===31)return {precision:'year',releaseWindow:y};return {precision:'day',start};}
 const month=/^([a-záéíóú]+)\s+(20\d{2}|\d{2})$/i.exec(raw);if(month&&months.includes(month[1].toLowerCase()))return {precision:'month',releaseWindow:(month[2].length===2?'20':'')+month[2]+'-'+String(months.indexOf(month[1].toLowerCase())+1).padStart(2,'0')};
 const year=/^(?:Año\s+)?(20\d{2})$/i.exec(raw);return year?{precision:'year',releaseWindow:year[1]}:null;
}
function vandalReleases(html){
 const rows=[],starts=[...String(html).slice(0,2500000).matchAll(/<td\b[^>]*class="tn18b mw200"[^>]*>/g)],platformMap={PC:'pc',PS5:'ps',PS4:'ps','Xbox Series X':'xbox','Xbox Series X/S':'xbox','Xbox One':'xbox',Switch:'switch','Switch 2':'switch'};
 for(let i=0;i<Math.min(starts.length,400);i++){
  const row=html.slice(starts[i].index,starts[i+1]?.index||html.length),date=reportedDate(row.match(/<b>([\s\S]*?)<\/b>/)?.[1]);if(!date)continue;
  const head=row.slice(0,row.indexOf('</tr>')),link=head.match(/<a\b[^>]*href="(https:\/\/vandal\.elespanol\.com\/juegos\/[^"#]+)"[^>]*>([\s\S]*?)<\/a>/);if(!link)continue;
  const platforms=[...new Set([...head.matchAll(/<span\b[^>]*>\s*<b>([^<]+)<\/b>/g)].map(m=>platformMap[text(m[1])]).filter(Boolean))];if(!platforms.length)continue;
  const candidate=row.match(/<img\b[^>]*src="(https:\/\/media\.vandal\.net\/[^" ]+)"/)?.[1];
  rows.push({title:text(link[2]),url:link[1],platforms,image:candidate,kind:'release',source:'Vandal · calendario editorial',sourceType:'editorial',...date});
 }
 for(const match of String(html).slice(0,2500000).matchAll(/<tr\b[^>]*itemtype="https?:\/\/schema\.org\/VideoGame"[^>]*>([\s\S]*?)<\/tr>/g)){
  const row=match[1],date=reportedDate(row.match(/<td\b[^>]*class="t08"[^>]*>([\s\S]*?)<\/td>/)?.[1]),title=text(row.match(/itemprop="name"[^>]*>([\s\S]*?)<\/span>/)?.[1]);if(!date||!title)continue;
  const route=row.match(/data-ruta="'juegos','([a-z0-9]+)','([a-z0-9-]+)','(\d+)'"/);if(!route)continue;
  const declared=text(row.match(/itemprop="operatingSystem gamePlatform"[^>]*>([\s\S]*?)<\/td>/)?.[1]),platforms=[...new Set((declared.match(/Xbox Series X(?:\/S)?|Xbox One|Switch(?: 2)?|PS[45]|\bPC\b/g)||[]).map(p=>platformMap[p]).filter(Boolean))];if(!platforms.length)continue;
  rows.push({title,url:'https://vandal.elespanol.com/juegos/'+route[1]+'/'+route[2]+'/'+route[3],platforms,kind:'release',source:'Vandal · calendario editorial',sourceType:'editorial',...date});
 }
 return [...new Map(rows.map(p=>[[p.url,p.start||p.releaseWindow,p.platforms.join(',')].join('|'),p])).values()];
}
module.exports={reportedDate,vandalReleases};
