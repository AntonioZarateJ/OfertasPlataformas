const dayMs=86400000;
const dates=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'});

function historyCutoff(now=Date.now()) {
    return new Date(Date.parse(dates.format(now))-89*dayMs).toISOString().slice(0,10);
}

function trimHistory(entry,now=Date.now()) {
    const cutoff=historyCutoff(now);
    const points=(entry?.points||[]).filter(point=>point.date>=cutoff).slice(-90);
    return {...entry,points};
}

module.exports={historyCutoff,trimHistory};
