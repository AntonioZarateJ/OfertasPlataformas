const {events}=require('./news-data.cjs');
const {radarCalendarDay,radarDayMs}=require('./assets/js/radar-calendar.js');
function agendaSummary(now=new Date()) {
    const today=radarCalendarDay(now);
    const upcoming=events.filter(event=>Date.parse(event.start)>=today).sort((a,b)=>Date.parse(a.start)-Date.parse(b.start));
    const selected=[];const used=new Set();
    for(const event of upcoming){
        const group=event.platforms[0];
        if(!used.has(group)&&['release','subscription','showcase'].includes(event.kind)){used.add(group);selected.push(event);}
        if(selected.length===3)break;
    }
    return {today:new Date(today).toISOString().slice(0,10),days:Array.from({length:7},(_,i)=>{
        const day=today+i*radarDayMs,date=new Date(day).toISOString().slice(0,10);
        return {date,count:events.filter(event=>event.start===date).length};
    }),items:selected.map(({title,start,platforms,kind,image})=>({title,start,platforms,kind,image}))};
}
module.exports={agendaSummary};
