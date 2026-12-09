const homeAgenda=document.getElementById('homeAgenda');
async function loadHomeAgenda(){
    try{
        const data=await requestJSON('/api/agenda',{ttl:300000,timeout:5000});
        if(!Array.isArray(data.days)||!Array.isArray(data.items)||!data.items.length)return;
        const format=new Intl.DateTimeFormat('es-MX',{weekday:'short',timeZone:'UTC'});
        const dateLabel=new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short',timeZone:'UTC'});
        const strip=homeAgenda.querySelector('.home-agenda-days');
        for(const day of data.days){
            if(!/^\d{4}-\d{2}-\d{2}$/.test(day.date))continue;
            const link=document.createElement('a');link.href='/calendario?dia='+day.date;
            link.className=day.count?'home-agenda-has-events':'';
            link.setAttribute('aria-label',dateLabel.format(Date.parse(day.date))+` · ${day.count} eventos nuevos`);
            const name=document.createElement('small');name.textContent=format.format(Date.parse(day.date));
            const date=document.createElement('strong');date.textContent=Number(day.date.slice(-2));
            const dot=document.createElement('span');dot.textContent=day.count?String(day.count):'·';
            link.append(name,date,dot);strip.append(link);
        }
        const list=homeAgenda.querySelector('.home-agenda-items');
        for(const item of data.items){
            if(!/^\d{4}-\d{2}-\d{2}$/.test(item.start)||!item.title)continue;
            const link=document.createElement('a');link.href='/calendario?dia='+item.start;
            const platform=item.platforms.find(key=>ECOSYSTEM_META[key])||'pc';
            link.href='/calendario?'+new URLSearchParams({dia:item.start,plataforma:platform});
            const icon=document.createElement('span');icon.className='home-agenda-art';
            icon.innerHTML='<i class="'+ECOSYSTEM_META[platform].icon+'" aria-hidden="true"></i>';
            if(safeURL(item.image)){const image=document.createElement('img');image.loading='lazy';image.decoding='async';image.alt='';image.src=safeURL(item.image);image.onerror=()=>image.remove();icon.append(image);}
            const copy=document.createElement('span');
            const when=document.createElement('small');when.textContent=dateLabel.format(Date.parse(item.start))+' · '+ECOSYSTEM_META[platform].name;
            const title=document.createElement('strong');title.textContent=item.title;
            copy.append(when,title);link.append(icon,copy);list.append(link);
        }
        homeAgenda.hidden=false;
    }catch{ }
}
window.addEventListener('DOMContentLoaded',()=>{if('IntersectionObserver'in window){const observer=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting)){observer.disconnect();void loadHomeAgenda();}},{rootMargin:'200px'});observer.observe(document.getElementById('homeAgendaSlot'));}else void loadHomeAgenda();});
