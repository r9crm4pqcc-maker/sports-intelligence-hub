import {setTab}from './sections.mjs';
import {key,iso} from './schedule.mjs';
import {snapshots} from './match-reports.mjs';
import {esc as e,fmt} from './graphics.mjs';
import {api} from './api.mjs';

const label={out:'Out',inactive:'Inactive',reserve:'On reserve',injured:'Injured',questionable:'Questionable',doubtful:'Doubtful',probable:'Probable',listed:'No designation',available:'Available','day-to-day':'Day to day',unverified:'Team report',projected:'Projected',starter:'Confirmed'};
const clean=s=>String(s||'').normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g,'').replace(/(iii|ii|iv|jr|sr)$/,'');
const unavailable=v=>['out','inactive','reserve'].includes(v);
const lineup=p=>p.lineup||(['starter','projected'].includes(p.status)?p.status:'');
const stamp=s=>s?.length===10?fmt(s,{month:'short',day:'numeric'}):new Date(s).toLocaleString('en-US',{timeZone:'America/Chicago',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+' CT';
function resolve(team,league,base,live){
 const slots=[],notes=new Map(),bio=new Map();
 const id=p=>{
  const n=clean(p.name);
  return n==='eliaspettersson'?n+p.pos:n;
 };
 const fixed=base?.players||[],all=live?.players||[],updates=all.filter(p=>p.unit!=='Rotation');
 const rotation=all.filter(p=>p.unit==='Rotation');
 const same=(p,q)=>id(p)===id(q)||league==='NHL'&&p.name.includes('. ')&&p.name[0]===q.name[0]&&clean(q.name).endsWith(clean(p.name.split('. ').at(-1)))&&p.pos===q.pos;
 const locked=league==='NFL'&&fixed.length>0;
 const projected=fixed.some(p=>lineup(p)==='projected');
 for(const p of fixed)bio.set(id(p),p);
 for(const p of [...fixed,...updates]){
  if(!p.name||!Object.hasOwn(label,p.status))continue;
  const uid=id(p),prior=notes.get(uid),role=lineup(p);
  if(!['starter','projected'].includes(p.status)){
   const keep=prior&&(locked&&fixed.includes(prior)&&!['inactive','out'].includes(p.status)||p.status==='unverified'||prior.status==='out'&&p.status!=='available'||prior.status==='inactive'&&!['available','out'].includes(p.status)||p.status==='listed'&&prior.status!=='unverified');
   if(!keep)notes.set(uid,prior&&p.status==='inactive'&&!p.reason?{...p,reason:prior.reason}:p);
  }
  if(!role||projected&&role==='projected'&&!fixed.includes(p))continue;
  const q={...p,lineup:role};
  if(role==='starter'){
   const found=fixed.filter(v=>same(q,v));
   if(found.length===1)q.name=found[0].name;
   const tag=bio.get(id(q));
   if(tag){q.dob=tag.dob||p.dob;q.jersey=tag.jersey||p.jersey}
  }
  const original=slots.find(v=>id(v)===id(q)&&v.lineup===role&&(v.pos===p.pos||league!=='NFL'));
  if(!original)slots.push(q);
  else{original.dob||=q.dob;original.number||=q.number}
 }
 const total=({NBA:5,Soccer:11})[league];
 const fullFeed=total&&new Set(updates.filter(p=>lineup(p)==='starter').map(id)).size===total;
 const fullSaved=total&&fixed.filter(p=>lineup(p)==='starter').length===total;
 const feedIds=new Set(updates.filter(p=>lineup(p)==='starter').map(id));
 const savedIds=new Set(fixed.filter(p=>lineup(p)==='starter').map(id));
 const used=new Set();
 const freshQB=updates.find(p=>p.pos==='QB'&&p.status==='starter');
 const freshG=updates.find(p=>p.pos==='G'&&p.status==='starter');
 
 const official=slots.filter(p=>{
  if(p.lineup!=='starter'||fullFeed&&!feedIds.has(id(p))||!fullFeed&&fullSaved&&!savedIds.has(id(p)))return false;
  if(league==='NFL'&&freshQB&&p.pos==='QB'&&!same(freshQB,p))return false;
  if(league==='NHL'&&freshG&&p.pos==='G'&&!same(freshG,p))return false;
  if(used.has(id(p)))return false;
  used.add(id(p));return true;
 });
 const confirmed=official.filter(p=>!unavailable(notes.get(id(p))?.status)||fixed.includes(notes.get(id(p)))&&feedIds.has(id(p)));
 for(const p of confirmed)if(!['available','listed','unverified','injured'].includes(notes.get(id(p))?.status))notes.delete(id(p));
 const expected=slots.filter(p=>{
  if(p.lineup!=='projected'||unavailable(notes.get(id(p))?.status))return false;
  if(confirmed.some(t=>id(t)===id(p)))return false;
  if(league==='NBA'&&confirmed.length>=5||league==='Soccer'&&confirmed.length>=11||league==='MLB'&&confirmed.some(t=>t.unit===p.unit))return false;
  if(league==='NFL'&&confirmed.filter(t=>t.unit===p.unit).length>=11)return false;
  if(league==='NFL'&&['QB','K','P','LS','C'].includes(p.pos)&&confirmed.some(t=>t.pos===p.pos))return false;
  return true;
 });
 const starters=[...confirmed,...expected].map(p=>({...p,tag:p.lineup==='starter'?null:notes.get(id(p))?.status}));
 return {team,starters,rotation,notes:[...notes.values()],asOf:base?.asOf,updated:!!updates.length,sources:[...new Set([...(base?.sources||[]),...(live?.sources||[])])]};
}
export function prepareGame(g){
 const stored=snapshots[key(g)]||[];
 return {...g,reports:[g.a,g.b].map((team,i)=>resolve(team,g.league,stored[i],g.live?.sides?.find(v=>v.team===team)))};
}
function row(p,role=false){
 const state=role?p.tag||p.lineup:p.status;
 const details=[p.reason,p.notice].filter(Boolean).join(' · ');
 const jersey=p.jersey||p.number;
 return `<div class="athlete"><span>${e(p.order?p.order+' · ':'')}${e(p.pos||'—')}</span><div>${e(p.name)}${jersey?` <span>#${e(jersey)}</span>`:''}${details?`<div class="reason">${e(details)}</div>`:''}</div><b class="tag ${e(state)}">${e(label[state])}</b></div>`;
}
function roster(t,i,g){
 const notes=t.notes,ruled=notes.filter(p=>p.status==='out'),watch=notes.filter(p=>['questionable','doubtful','day-to-day','probable'].includes(p.status));
 const absent=notes.filter(p=>['inactive','reserve'].includes(p.status));
 const injured=notes.filter(p=>p.status==='injured');
 const rest=notes.filter(p=>![...ruled,...watch,...absent,...injured].includes(p));
 const confirmed=t.starters.filter(p=>p.lineup==='starter'),projected=t.starters.filter(p=>p.lineup==='projected');
 const units=list=>[...new Set(list.map(p=>p.unit))].map(u=>`<h4>${e(u)}</h4>${list.filter(p=>p.unit===u).map(p=>row(p,true)).join('')}`).join('');
 const summary=[confirmed.length&&confirmed.length+' confirmed',projected.length&&projected.length+' projected'].filter(Boolean).join(' · ');
 const names={NFL:'Starting units',NBA:'Starting five',Soccer:'Starting XI',NHL:'Lines, pairs & goalies',MLB:'Batting order & pitcher'};
 const source=[...new Set(t.sources.filter(s=>/^https:\/\//.test(s)).map(s=>`<a target="_blank" rel="noopener noreferrer" href="${e(s)}">${e(new URL(s).hostname.replace(/^(www\.|ak-static\.cms\.|site\.api\.)/,'').replace('rotowire.com','RotoWire'))} ↗</a>`))];

 return `<article class="panel lineup">
 <small>${i?'Home':'Away'}${t.asOf?' · Report '+e(stamp(t.asOf)):''}</small><h3>${e(t.team)}</h3>
 ${summary?`<details data-preserve="line-${i}"><summary>${names[g.league]}<span>${e(summary)}</span></summary>${confirmed.length?units(confirmed):''}${projected.length&&confirmed.length?'<h4>Projected roles</h4>':''}${units(projected)}</details>`:'<p class="pending">Lineup unavailable</p>'}
 ${ruled.length?`<h4 class="out">Ruled out · ${ruled.length}</h4>${ruled.map(p=>row(p)).join('')}`:''}
 ${absent.length?`<h4>Inactive & reserve · ${absent.length}</h4>${absent.map(p=>row(p)).join('')}`:''}
 ${injured.length?`<h4>Injuries · availability unconfirmed</h4>${injured.map(p=>row(p)).join('')}`:''}
 ${watch.length?`<h4>Game status</h4>${watch.map(p=>row(p)).join('')}`:''}
 ${rest.length?`<details data-preserve="more-${i}"><summary>Other reports<span>${rest.length}</span></summary>${rest.map(p=>row(p)).join('')}</details>`:''}
 ${!notes.length?'<p class="pending">No injury designations received.</p>':''}
 ${source.length?`<div class="reportLinks">${source.join('')}</div>`:''}</article>`;
}
export function availabilityHTML(g){
 const fight=g.league==='UFC';
 const updated=g.live?.updated||g.live?.bout;
 const info=g.failed?'Refresh unavailable'+(g.reports.some(t=>t.sources.length)?' · last reports shown':''):!g.checked?'Checking game reports…':(updated?'Feed checked ':'No new report · checked ')+stamp(g.checked);
 return `<section class="section reports">
 <div class="reportsHead"><h2>${fight?'Bout status':'Lineups & injuries'}</h2><button id="refreshReports" type="button">Refresh</button></div>
 <p class="pending" id="feedStatus" role="status">${e(info)}</p>
 ${fight?`<p class="panel">${e(g.live?.bout||g.bout||'No bout update available')} · Fighter medical clearance unavailable.</p>`:`<div class="grid">${g.reports.map((s,i)=>roster(s,i,g)).join('')}</div>`}
 </section>`;
}
export function mountReports(app,game,back,decode){
 let dead=false,busy=false,controller,g=game;
 function render(){
  const opened=[...app.querySelectorAll('details[open]')].map(t=>t.dataset.preserve);
  const focused=document.activeElement?.id==='refreshReports';
  const tab=app.querySelector('[data-tab][aria-pressed=true]')?.dataset.tab||'0';
  app.innerHTML=decode(g,back);
  setTab(app,tab);
  for(const button of app.querySelectorAll('[data-tab]'))button.onclick=()=>setTab(app,button.dataset.tab);
  for(const el of app.querySelectorAll('details'))if(opened.includes(el.dataset.preserve))el.open=true;
  const b=app.querySelector('#refreshReports');b.onclick=refresh;
  if(focused)b.focus({preventScroll:true});
 }
 async function refresh(){
  if(dead||busy)return;
  busy=true;controller=new AbortController();
  const stop=setTimeout(()=>controller.abort(),21000);
  app.querySelector('#feedStatus').textContent='Checking game reports…';
  try{
   const res=await fetch(api('/availability/'+g.league+'/'+g.date+'?game='+encodeURIComponent(key(g))),{cache:'no-store',signal:controller.signal});
   if(!res.ok)throw Error('Missing report');
   const live=await res.json();if(!Array.isArray(live.sides))throw Error('Missing sides');
   const old=g.live;
   if(old)live.sides=live.sides.map((s,i)=>{
    const before=old.sides[i];if(!before)return s;
    if(!s.players.length)return before;
    const hasLineup=s.players.some(p=>lineup(p)==='starter');
    const saved=before.players.filter(p=>!s.players.some(v=>clean(v.name)===clean(p.name)&&v.pos===p.pos)&&(!hasLineup||lineup(p)!=='starter'));
    return {...s,players:[...saved,...s.players],sources:[...new Set([...before.sources,...s.sources])]};
   });
   g={...game,live,checked:live.checkedAt,failed:false};
  }catch{g={...g,failed:true}}
  finally{clearTimeout(stop);busy=false;if(!dead)render()}
 }
 function resume(){if(!document.hidden&&Math.abs(Date.parse(g.date)-Date.parse(iso(Date.now())))<=86400000)refresh()}
 render();refresh();
 const interval=setInterval(resume,120000);document.addEventListener('visibilitychange',resume);
 return ()=>{dead=true;controller?.abort();clearInterval(interval);document.removeEventListener('visibilitychange',resume)};
}
