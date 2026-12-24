import {tdRead}from './touchdowns.mjs';
import {team,norm,compat,digits,red,cueLucky} from './model.mjs';
import {key} from './schedule.mjs';
import {prepareGame} from './availability.mjs';
import {esc as e,clock,teamMark} from './graphics.mjs';
import {profiles} from './prop-profiles.mjs';
import {scaleProp} from './learn.mjs';
const root=n=>n?1+(n-1)%9:0;
const master=n=>n<10||[11,22,33].includes(n)?n:master(digits(n));
const family=n=>!n?'':[3,6,9].includes(root(n))?'3·6·9':[2,4,8].includes(root(n))?'2·4·8':'1·5·7';
const bio=new Map(profiles.map(v=>[norm(v.team)+'/'+norm(v.name),v]));
export function propDay(date){
 const d=Number(date.slice(-2)),compound=({'2026-11-15':27,'2026-11-16':28})[date]||digits(date);
 return {compound,day:master(compound),dateNumber:d,second:red(d),active:[...new Set([family(compound),family(d)])]};
}
export function luckyCode(dob){
 return cueLucky(dob);
}
const show=n=>n===master(n)?String(n):n+'/'+master(n);
export function signals(date,p,teamLP,qbLP){
 const {day,compound,dateNumber,active,second}=propDay(date);
 if(!p.dob||!/^\d{4}-\d\d-\d\d$/.test(p.dob)||p.dob>=date||!Number.isFinite(Date.parse(p.dob)))return null;
 const [,m,d]=p.dob.split('-').map(Number);
 const total=digits(p.dob),lp=master(total),personal=master(m)+master(d)+root(day);
 const year=red(red(m)+red(d)+root(+date.slice(0,4)));
 const month=red(year+Number(date.slice(5,7)));
 const jersey=/^\d{1,3}$/.test(String(p.jersey??p.number??''))?Number(p.jersey??p.number):null;
 const triad=[lp,d].some(x=>active.includes(family(x)));
 const exact=jersey!=null&&jersey===dateNumber;
 const calendar=exact||jersey>0&&root(jersey)===root(dateNumber);
 const links=[[teamLP,'team'],[qbLP,'QB']].filter(([v])=>v).map(([n,k])=>({n,k,c:compat(lp,n)})).sort((a,b)=>b.c-a.c);
 const link=links[0],flow=!!link&&link.c>=0;
 const layers=[triad,calendar,flow].filter(Boolean).length;
 const hits=[triad?'Family '+[...new Set([lp,d].map(family).filter(f=>active.includes(f)))].join(' + '):'',calendar?'Jersey #'+jersey+(exact?' exact':' → '+root(jersey)):'',flow?(link.c?'Friendly ':'Neutral ')+link.k+' '+link.n:''].filter(Boolean);
 const bonus=[];
 if(total===compound)bonus.push('Life Path mirrors '+show(compound));else if(lp===day)bonus.push('Day match '+day);
 if(personal===compound)bonus.push('Personal day mirrors '+show(compound));else if(master(personal)===day)bonus.push('Personal day '+day);
 if(d===dateNumber)bonus.push('Birth day '+d);else if(red(d)===second||lp===second)bonus.push('Secondary '+second);
 if(jersey>0&&jersey===personal)bonus.push('Personal day = jersey');
 const points=layers*10+Number(exact)*2+Number(link?.c===1)+bonus.length-(link?.c===-1?1:0);
 return {lp,links,month,lucky:p.lucky??luckyCode(p.dob),calculatedLucky:luckyCode(p.dob),layers,points,hits,bonus,personal:show(personal),path:show(total),birth:d===red(d)?String(d):d+'/'+red(d),jersey};
}
function market(league,p,s,active){
 const role=p.role||p.pos||'',pos=p.pos;
 if(league==='NFL'){
  if(!/^(RB[12]|WR[123]|TE[12]|WR|RB|TE)$/.test(role))return '';
  if(s.td?.qualifies)return 'Anytime TD';
  if(role==='TE2')return '';
  return role.startsWith('RB')?'Rushing yards':'Receiving yards';
 }
 if(league==='NBA')return /^(PG|G)$/.test(pos)?'Assists':/^(C|PF)$/.test(pos)?'Rebounds':'Points';
 if(league==='Soccer')return /^(FW|F|CF|LW|RW|ST|CAM|AM|Penalty taker|Set pieces)$/.test(role)?s.layers===3?'Anytime goal':'Shot on target':'';
 if(league==='NHL'){
  if(!/^(Line [12]|Pair 1|PP1)$/.test(p.unit)&&!p.pp1)return '';
  return p.pos==='D'?'Point':s.layers===3?'Anytime goal':'Shots on goal';
 }
 if(league==='MLB')return p.unit==='Pitcher'?'Pitcher strikeouts':p.order>=1&&p.order<=6?'Hit':'';
 if(league==='UFC')return 'Significant strikes';
 return '';
}
export function candidates(game){
 const g=game.reports?game:prepareGame(game);
 const f=propDay(g.date),results=[];
 if(/cancel|withdraw|postpon|scrapp/i.test(g.live?.bout||g.bout||''))return [];
 for(const [i,t]of g.reports.entries()){
  const club=team(t.team,g.league);
  const teamLP=club?.date?master(digits(club.date)):0;
  const qb=t.starters.find(v=>v.pos==='QB'&&v.lineup==='starter');
  const qbDOB=qb?.dob||(qb?.name==='Tommy DeVito'?'1998-08-07':qb?.name==='Patrick Mahomes'?'1995-09-17':null)||bio.get(norm(t.team)+'/'+norm(qb?.name))?.dob;
  const fight=g.league==='UFC';
  let starters=t.starters;
  if(g.league==='NFL')starters=[...starters,...(t.rotation||[]).map(p=>({...p,lineup:'projected'}))];
  if(fight&&g.segment==='Main card')starters=[{dob:i?g.birthB:g.birthA,name:t.team,pos:'Main card',lineup:'starter'}];
  if(g.league==='NFL'&&g.date==='2026-12-21'&&g.a==='New England Patriots'&&g.b==='Kansas City Chiefs'){
   starters=[...starters,...profiles.filter(v=>v.team===t.team&&['RB2','TE2'].includes(v.role)&&!starters.some(p=>norm(p.name)===norm(v.name))).map(v=>({...v,pos:v.role.slice(0,2),lineup:'projected'}))];
  }
  for(const raw of starters){
   const ref=bio.get(norm(t.team)+'/'+norm(raw.name));
   const known=ref&&g.date==='2026-12-21'?ref:null;
   if(known?.name==='Elias Pettersson'&&raw.pos!=='D')continue;
   if(g.league==='NFL'&&raw.unit==='Special teams'&&known?.role!=='RB2')continue;
   const p={...known,...raw,jersey:raw.jersey||raw.number||known?.jersey,dob:raw.dob||known?.dob};
   if(t.notes.some(n=>norm(n.name)===norm(p.name)&&!(n.jersey&&p.jersey&&n.jersey!==p.jersey)&&!['listed','available'].includes(n.status)))continue;
   if(p.lineup!=='starter'&&!(g.league==='NHL'&&known||g.league==='NFL'&&p.role))continue;
   if(g.league==='UFC'&&g.segment!=='Main card')continue;
   const s=signals(g.date,p,teamLP===2?11:teamLP,qbDOB?master(digits(qbDOB)):0);
   if(!s)continue;
   if(g.league==='NFL'){
    s.td=tdRead(s,f,s.links,p.usage);
    if(p.role==='TE2'&&!p.usage&&s.td.hits.length<3)continue;
   }
   if(s.layers<2&&!s.td?.qualifies)continue;
   const kind=market(g.league,p,s,f.active);if(!kind)continue;
   if(kind==='Anytime TD'){
    s.hits=s.td.hits;s.bonus=s.td.notes;s.points=30+s.td.rank+s.td.hits.length+(s.td.priority?4:0);
   }
   const scaled=scaleProp(s);
   if(scaled.drop)continue;
   s.points=scaled.points;if(scaled.tag)s.learnTag=scaled.tag;
   const role=p.role||[g.league==='NHL'?p.unit:'',p.pos].filter(Boolean).join(' · ');
   results.push({...s,game:g,team:t.team,name:p.name,market:kind,role,projected:p.lineup==='projected',src:p.source,club});
  }
 }
 return results;
}
export function shortlist(games){
 const pool=games.flatMap(candidates).sort((a,b)=>Number(Date.parse(a.game.stamp)<=Date.now())-Number(Date.parse(b.game.stamp)<=Date.now())||b.points-a.points||Number(a.projected)-Number(b.projected)||a.name.localeCompare(b.name));
 const seen=new Set(),out=[];
 for(const p of pool){
  const id=key(p.game)+'/'+norm(p.name);if(seen.has(id))continue;
  seen.add(id);out.push(p);if(out.length===12)break;
 }
 return out;
}
export function cards(list,league='All',compact=false){
 if(!list.length)return '<p class="propempty">No qualifying props. Waiting for eligible roles, verified birthdates or a second alignment.</p>';
 return '<div class="grid propgrid">'+list.map((p,i)=>{
 const g=p.game;
 const href='#props/'+g.date+'/'+league+'/'+key(g);
 return `<article class="panel prop"><div class="proptop"><small>${compact?'':String(i+1).padStart(2,'0')+' · '}${e(g.league)} · ${e(p.role)}</small><strong>${p.market==='Anytime TD'?p.hits.length+' direct codes':p.layers+'/3 matches'}</strong></div>
 <div class="propname">${teamMark(p.club,p.team,g.league,g.logos?.[p.team===g.a?0:1],0)}<div><h3>${e(p.name)}</h3><b>${e(p.market)}${p.td?.priority?' · Priority':''}${p.learnTag?` · ${e(p.learnTag)}`:''}</b></div></div>
 <div class="signals">${p.hits.map(h=>'<span>'+e(h)+'</span>').join('')}</div>
 <div class="reason">Life Path ${p.path} · Birth day ${p.birth} · Personal month ${p.month} · Personal day ${p.personal}${p.lucky?' · Lucky '+e(p.lucky)+(p.lucky!==p.calculatedLucky?' (supplied, calculated '+p.calculatedLucky+')':''):''}${p.jersey!=null?' · #'+e(p.jersey):''}${p.bonus.length?'<br>'+e(p.bonus.join(' · ')):''}</div>
 ${p.td?.usage?`<div class="reason">Through Dec 20 · ${p.td.usage.rush} carries · ${p.td.usage.catches} catches · ${p.td.usage.td} TDs</div>`:''}
 <div class="propfoot"><span>${p.projected?'Projected role':'Confirmed role'}${g.stamp&&Date.parse(g.stamp)<=Date.now()?'<br>After start':g.time?'<br>'+e(clock(g.time))+' CT':''}</span>${compact?e(p.team):`<a data-game href="${href}">${e(g.a)} ${g.league==='UFC'?'vs':'@'} ${e(g.b)} ↗</a>`}</div></article>`;
 }).join('')+'</div>';
}
export const guide=date=>{
 const d=propDay(date);
 return `<div class="propguide"><b>${show(d.compound)} day · ${d.dateNumber===d.second?d.second:d.dateNumber+'/'+d.second} secondary</b><p>Active families &nbsp; ${d.active.join(' &nbsp; / &nbsp; ')}</p>
 <details data-preserve="propguide"><summary>How players qualify</summary><p>Standard props need two matches. The three checks are Life Path or birthday family, jersey and calendar day, and friendly or neutral compatibility with the player’s own team or starting QB. Unknowns earn nothing. Exact matches and personal days break ties.</p><p>Up to 12 per slate. Upcoming games appear first. After-start cards are for review. Anytime TD uses its own checks for Life Path, birthday, personal month and day, jersey and known lucky number. A 7 and 11 pair or a reversed birthday carries extra weight. A reversed birthday and its shared root count once. Lucky numbers join the first digit of the birth month to the year digit. A single ending 0 stays. Two or three zeros in a row are skipped. The number stays whole, and so does its reverse. 61 also covers the 16th of the month, the 16th and 61st days of the year, and years ending in 16 or 61. Supplied values take precedence. Multiple players can qualify per game. Priority requires at least three direct codes and a mirror or 7/11 match. A second tight end needs documented receiving usage or three direct codes. Uncertain injuries are excluded. Projected depth roles are labeled.</p><p>These are matchup ideas. A match count measures numerology alignment and does not estimate a hit rate. No prices or yardage lines are assumed. Players without a jersey or team link can only earn a family match, so solo athletes often pass.</p></details>
 </div>`;
};
