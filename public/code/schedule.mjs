export const sports=['NFL','NBA','NHL','Soccer','MLB','UFC'];
export const central=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'});
export const centralTime=(stamp,zone='America/Chicago')=>new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(stamp));
export const iso=stamp=>central.format(new Date(stamp));
export const plus=(date,n)=>new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10);
export const utc=(date,time)=>{
 if(!time)return '';
 const probe=new Date(date+'T'+time+'Z');
 const offset=centralTime(probe)===(String((+time.slice(0,2)+19)%24).padStart(2,'0')+time.slice(2))?5:6;
 return new Date(+probe+offset*3600000).toISOString();
};
const circuits={NFL:'football/nfl',NBA:'basketball/nba',NHL:'hockey/nhl',Soccer:'soccer/all',UFC:'mma/ufc'};
export function source(league,day){
 if(league==='MLB')return 'https://statsapi.mlb.com/api/v1/schedule?sportId=1&hydrate=venue&date='+day;
 if(!sports.includes(league))throw Error('Unknown sport');
 const dates=day.replaceAll('-','');
 return 'https://site.api.espn.com/apis/site/v2/sports/'+circuits[league]+'/scoreboard?limit=500&dates='+dates+(league==='UFC'||league==='Soccer'?'-'+plus(day,1).replaceAll('-',''):'');
}
export function parseFeed(league,day,json){
 const rows=[];
 const add=(a,b,stamp,info={})=>{
  if(!a||!b||a===b||!stamp||!Number.isFinite(Date.parse(stamp))||iso(stamp)!==day)return;
  rows.push({a,b,stamp,league,date:day,time:centralTime(stamp),competition:league,...info});
 };
 if(league==='MLB'){
  if(!Array.isArray(json.dates))throw Error('No baseball calendar');
  for(const cal of json.dates)for(const g of cal.games||[]){
   if(/cancel|postpone/i.test(g.status?.detailedState))continue;
   add(g.teams?.away?.team?.name,g.teams?.home?.team?.name,g.gameDate,{venue:g.venue?.name,city:g.venue?.location?.city,id:g.gamePk});
  }
 }else{
  if(!Array.isArray(json.events))throw Error('No fixtures');
  for(const e of json.events)for(const c of e.competitions||[]){
   if(league!=='UFC'&&/cancel|postpone/i.test(c.status?.type?.description))continue;
   const ufc=league==='UFC',k=c.competitors||[];
   const home=k.find(v=>v.homeAway==='home')||k[0],away=k.find(v=>v!==home);
   const title=v=>v?.team?.displayName||v?.athlete?.displayName||v?.athlete?.fullName;
   const venue=c.venue||e.venue||e.venues?.[0],stamp=ufc?e.date:c.date||e.date;
   const info={competition:ufc?e.name:league==='Soccer'?e.league?.name||e.season?.slug?.replace(/-/g,' ')||'Soccer':league,week:e.week?.number,city:venue?.address?.city,venue:venue?.fullName,id:c.id||e.id,logos:[away?.team?.logo,home?.team?.logo],teamIds:[away?.team?.id,home?.team?.id],circuit:e.league?.slug};
   if(ufc){
    info.bout=c.status?.type?.description;info.segment='Event';info.division=c.type?.text||c.type?.abbreviation;
    for(const [v,key]of [[away,'birthA'],[home,'birthB']])if(v?.athlete?.dateOfBirth)info[key]=v.athlete.dateOfBirth.slice(0,10);
   }
   add(title(away),title(home),stamp,info);
  }
 }
 return rows;
}
const canonical=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\b(fc|afc|sc|cf|cd|sl|ac|ca|club|sporting|de|the)\b/g,'').replace(/[^a-z0-9]/g,'').replace(/^losangeles/,'la').replace(/^manchesterutd/,'manchesterunited').replace(/^manutd/,'manchesterunited');
export const key=g=>[g.league,g.date,canonical(g.a),canonical(g.b),g.league==='MLB'?g.id||g.time:''].join('-');
export function combine(saved,fresh){
 const a=saved.map(g=>({...g}));const claimed=new Set();
 for(const g of fresh){
  const i=a.findIndex((s,j)=>!claimed.has(j)&&s.league===g.league&&s.date===g.date&&(
   canonical(s.a)===canonical(g.a)&&canonical(s.b)===canonical(g.b)||
   s.league==='UFC'&&canonical(s.a)===canonical(g.b)&&canonical(s.b)===canonical(g.a)||
   s.league==='Soccer'&&s.time===g.time&&[canonical(s.a),canonical(s.b)].some(v=>v&&[canonical(g.a),canonical(g.b)].includes(v))));
  if(i<0){a.push(g);claimed.add(a.length-1)}
  else{
   const s=a[i];
   a[i]={...g,...s,venue:s.venue||g.venue,city:s.city||g.city,stamp:s.league==='UFC'?s.stamp:g.stamp,time:s.league==='UFC'?s.time:g.time};
   claimed.add(i);
  }
 }
 return a.map(g=>({...g,stamp:g.stamp||utc(g.date,g.time)}));
}
export function localClock(g){
 const zone={
  'Premier League':'Europe/London','La Liga':'Europe/Madrid','LaLiga':'Europe/Madrid','LaLiga 2':'Europe/Madrid','Liga Portugal':'Europe/Lisbon','Saudi Pro League':'Asia/Riyadh','Süper Lig':'Europe/Istanbul','A-League Men':'Australia/Sydney'
 }[g.competition];
 const city=g.city||'';
 if(!g.stamp)return '';
 let tz=g.zone||zone;
 if(/Ponta Delgada/i.test(city))tz='Atlantic/Azores';
 else if(/Düsseldorf/i.test(city))tz='Europe/Berlin';
 if(!tz&&g.league!=='Soccer'){
  const k=city||g.b;
  if(/Phoenix|Arizona|Glendale/i.test(k))tz='America/Phoenix';
  else if(/Las Vegas|Los Angeles|San (Jose|Diego|Francisco)|Seattle|Vancouver|Inglewood|Anaheim|Oakland|Sacramento|Portland|Golden State|Santa Clara|Paradise|San Francisco|Vegas Golden Knights|LA Clippers/i.test(k))tz='America/Los_Angeles';
  else if(/Denver|Calgary|Edmonton|Salt Lake|Utah|Colorado/i.test(k))tz='America/Denver';
  else if(/Kansas City|Chicago|Dallas|Oklahoma|Minnesota|Houston|Texas|San Antonio|Green Bay|New Orleans|Milwaukee|Nashville|Winnipeg|St.? Louis|Arlington|Minneapolis|St.? Paul|Memphis|Tennessee/i.test(k))tz='America/Chicago';
  else if(/New York|New Jersey|East Rutherford|Buffalo|Washington|New England|Miami|Detroit|Philadelphia|Boston|Atlanta|Pittsburgh|Cincinnati|Cleveland|Charlotte|Toronto|Montreal|Ottawa|Indianapolis|Jacksonville|Tampa|Raleigh|Florida|Brooklyn|Orlando|Baltimore|Tampa Bay|Columbus|Carolina|Foxborough|Landover|Sunrise/i.test(k))tz='America/New_York';
 }
 return tz?centralTime(g.stamp,tz):'';
}
