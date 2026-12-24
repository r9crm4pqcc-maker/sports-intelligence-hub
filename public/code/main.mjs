import {checkForm,checkOne}from './player-check.mjs';
import {mountReports}from './availability.mjs';
let closeReports;
import {fixtures}from './fixtures.mjs';
import {team,norm}from './model.mjs';
import {decode}from './decode.mjs';
import {sports,iso,plus,key,combine}from './schedule.mjs';
import {guide,cards,shortlist}from './props.mjs';
import {leagueMark,teamMark,icon,esc as e,fmt,clock,badge}from './graphics.mjs';
import {api}from './api.mjs';
const host=()=>document.getElementById('app');
let app=host();
document.addEventListener('load',ev=>{if(ev.target.matches?.('.mark img'))ev.target.parentElement.classList.add('loaded')},true);
let mode=location.hash.startsWith('#props/')?'props':'games';
const cacheReports=new Map();

let queue=0;
const today=()=>iso(Date.now());
const tabs=['All',...sports];
const aliases={sportscode:'NFL',nba:'NBA',mlb:'MLB',nhl:'NHL',soccer:'Soccer',ufc:'UFC'};
const hash=(day,league,id)=>(mode==='props'?'#props/':'#games/')+day+'/'+league+(id?'/'+id:'');
const store=new Map();
let seq=0,current,query='',previous='',prevScroll=0;
function getRoute(){
 const [,day,league,id]=location.hash.split('/');
 const valid=/^(?:19[6-9]\d|20[0123]\d)-\d\d-\d\d$/.test(day)&&Number.isFinite(Date.parse(day))&&plus(day,0)===day;
 return {day:valid?day:today(),league:tabs.includes(league)?league:aliases[location.hash.slice(1)]||'All',id};
}
const base=day=>fixtures.filter(v=>v.date===day);
const pack=(day,league)=>day+'/'+league;
const choose=league=>league==='All'?sports:[league];
const getGames=({day,league})=>choose(league).flatMap(k=>combine(base(day).filter(s=>s.league===k),store.get(pack(day,k))?.rows||[])).sort((a,b)=>(a.time||'99').localeCompare(b.time||'99'));
async function sync(day,league){
 const k=pack(day,league);
 if(day<'2020-01-01'){store.set(k,{rows:[],at:Date.now(),ok:false});return}
 const active=store.get(k);
 if(active?.inflight)return active.inflight;
 if(active&&Date.now()-active.at<120000)return;
 const task=(async()=>{
  try{
   const data=await fetch(api('/calendar/'+league+'/'+day),{signal:AbortSignal.timeout(8000)});
   if(!data.ok||!data.headers.get('content-type')?.includes('json'))throw Error('Unreachable');
   const list=await data.json();
   if(!Array.isArray(list))throw Error('No list');
   store.set(k,{rows:list,at:Date.now(),ok:true});
  }catch{store.set(k,{rows:active?.rows||[],at:Date.now(),ok:false})}
 })();
 store.set(k,{...active,inflight:task});return task;
}
function jump(r,rows){
 const other=[...new Set(fixtures.filter(g=>g.league===r.league||r.league==='All').map(g=>g.date))].sort();
 const next=other.find(d=>d>r.day),prev=other.findLast(d=>d<r.day&&+r.day.slice(0,4)-Number(d.slice(0,4))<=1);
 return `<div class="empty">${icon(r.league)}<h2>${query?'No matches for this search':rows?'No fixtures on this date':'No games loaded for this date'}</h2>
 ${query?'<button id="clear">Clear search</button>':`<p>Choose another day or jump to a saved schedule.</p><div class="jumps">${[prev,next].filter(Boolean).map(d=>`<a href="${hash(d,r.league)}">${fmt(d)}</a>`).join('')}</div>`}</div>`;
}
function line(g,r){
 return `<a href="${hash(r.day,r.league,key(g))}" class="match" data-game>
 <div class="versus">${[g.a,g.b].map((s,i)=>`<div>${teamMark(team(s,g.league),s,g.league,g.logos?.[i],i)}<span>${e(s)}</span></div>`).join('')}</div>
 <div class="when"><b>${e(clock(g.time))}</b><span>${e(g.league==='UFC'&&/cancel|postpon|withdraw|scrapp/i.test(g.bout||'')&&g.bout||g.segment||g.bowl&&'Super Bowl '+g.bowl||g.competition!=='Soccer'&&g.league==='Soccer'&&g.competition||g.week&&g.league==='NFL'&&'Week '+g.week||'CT')}</span></div></a>`;
}
function fixturesView(r){
 app=host();
 if(!app||r.id||!document.getElementById('cards'))return;
 const all=getGames(r);
 const props=mode==='props';
 for(const b of app.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',b.dataset.mode===mode);
 const note=document.getElementById('guide');
 const extra=document.getElementById('extra');
 if(props&&!note.innerHTML)note.innerHTML=guide(r.day);
 if(props&&!extra.innerHTML){extra.innerHTML=checkForm(r.day);extra.querySelector('form').onsubmit=ev=>checkOne(ev,r.day)}
 if(!props)extra.innerHTML='';
 if(!props)note.innerHTML='';
 document.getElementById('search').placeholder=props?'Find a player or team':'Find a team or fighter';
 if(props){
  const list=shortlist(all.map(g=>({...g,live:cacheReports.get(key(g))?.live})));
  const picks=list.filter(p=>norm([p.team,p.name,p.market,p.game.a,p.game.b].join(' ')).includes(norm(query)));
  document.getElementById('count').textContent=picks.length+' player prop'+(picks.length===1?'':'s');
  const matching=all.filter(g=>cacheReports.get(key(g))?.live?.updated).length;
  document.getElementById('status').textContent=matching?matching+' updated games':'Saved reports';
  document.getElementById('cards').innerHTML=query&&!picks.length?'<p class="propempty">No matching players on this shortlist.</p>':cards(picks,r.league);
  return;
 }
 const rows=all.filter(g=>norm([g.a,g.b,g.competition,g.city,g.venue,g.division].join(' ')).includes(norm(query)));
 const updates=choose(r.league).map(k=>store.get(pack(r.day,k)));
 const busy=updates.some(z=>!z||z.inflight);
 const good=updates.filter(z=>z?.ok);
 const status=busy?'Checking schedules…':!good.length?'Saved schedule':good.length!==updates.length?'Saved + updated schedules':'Schedule checked';
 document.getElementById('status').textContent=status;
 document.getElementById('count').textContent=rows.length+' '+(r.league==='UFC'?(rows.length===1?'bout':'bouts'):rows.length===1?'game':'games');
 const cardBox=document.getElementById('cards');
 cardBox.innerHTML=rows.length?choose(r.league).map(k=>{
  const list=rows.filter(g=>g.league===k);if(!list.length)return '';
  const heading=k==='UFC'?list[0].competition:k;
  return `<section class="league"><h2>${leagueMark(k)}${e(heading)} <span>${list.length}</span></h2><div class="schedule">${list.map(g=>line(g,r)).join('')}</div></section>`;
 }).join(''):busy&&!query?'<div class="empty">Loading schedule…</div>':jump(r,good.length===updates.length);
 const clear=document.getElementById('clear');if(clear)clear.onclick=()=>{query='';document.getElementById('search').value='';fixturesView(r)};
}
function board(r){
 app=host();
 if(!app)return;
 const day=r.day;
 const days=[-3,-2,-1,0,1,2,3].map(n=>plus(day,n));
 const dates=days.map(d=>`<a href="${hash(d,r.league)}" aria-label="${fmt(d)}" ${d===day?'aria-current="date"':''}><span>${d===today()?'Today':fmt(d,{weekday:'short'})}</span><b>${Number(d.slice(-2))}</b></a>`).join('');
 const leagues=tabs.map(k=>`<a href="${hash(day,k)}" ${r.league===k?'aria-current="page"':''}>${leagueMark(k)}<span>${k}</span></a>`).join('');
 app.innerHTML=`<h1 class="sr">Game schedule</h1>
 <div class="sports">${leagues}</div>
 <div class="calendar"><div class="caldate"><label class="date">${icon('calendar')}${fmt(day,{month:'long',year:'numeric'})}<input aria-label="Choose game date" type="date" value="${day}" min="1967-01-01" max="2039-12-31"></label>${day!==today()?`<a href="${hash(today(),r.league)}">Today</a>`:''}</div>
 <div class="days">${dates}</div></div>
 <nav class="switcher" aria-label="Slate view"><button data-mode="games">Games</button><button data-mode="props">Player props</button></nav>
 <div id="guide"></div>
 <div class="tools"><div><h2 id="count"></h2><p><span id="status"></span> · Central time</p></div>
 <label class="find">${icon('search')}<input type="search" id="search" autocomplete="off" placeholder="Find a team or fighter" aria-label="Search games" value="${e(query)}"></label></div>
 <div id="cards"></div><div id="extra"></div>`;
 for(const b of app.querySelectorAll('[data-mode]'))b.onclick=()=>{
  if(mode===b.dataset.mode)return;
  mode=b.dataset.mode;history.replaceState(null,'',hash(r.day,r.league));previous=location.hash;query='';document.getElementById('search').value='';fixturesView(r);
  if(mode==='props')refreshProps(r);else queue++;
 };
 const input=app.querySelector('[type=date]');
 input.onchange=()=>{if(input.validity.valid&&input.value)location.hash=hash(input.value,r.league)};
 document.getElementById('search').oninput=ev=>{query=ev.target.value;fixturesView(r)};
 fixturesView(r);
}
async function draw(){
 app=host();
 if(!app)return;
 queue++;closeReports?.();closeReports=null;
 const token=++seq;
 mode=location.hash.startsWith('#props/')?'props':'games';
 const r=getRoute(),back=hash(r.day,r.league);
 const restore=current?.id&&previous===back;
 current=r;
 if(!restore)query='';
 if(!r.id){
  previous=back;board(r);document.title='SportsCode · '+fmt(r.day);
  window.scrollTo(0,restore?prevScroll:0);
  await Promise.all(choose(r.league).map(k=>sync(r.day,k)));
  if(token===seq){fixturesView(r);if(restore)window.scrollTo(0,prevScroll);if(mode==='props')refreshProps(r)}
 }else{
  window.scrollTo(0,0);
  let g=getGames(r).find(g=>key(g)===r.id);
  if(!g){
   app.innerHTML='<div class="empty">Loading game…</div>';
   await Promise.all(choose(r.league).map(k=>sync(r.day,k)));
   if(token!==seq)return;g=getGames(r).find(g=>key(g)===r.id);
  }
  if(!g){app.innerHTML=`<div class="empty"><h2>Game unavailable</h2><a class="back" href="${back}">Back to games</a></div>`;return}
  document.title=g.a+' · '+g.b+' | SportsCode';
  closeReports=mountReports(app,{...g,live:cacheReports.get(key(g))?.live},back,decode);
 }
}
document.addEventListener('click',ev=>{if(ev.target.closest?.('[data-game]'))prevScroll=scrollY});
history.scrollRestoration='manual';
if(!globalThis.__SC_WIRED){
 globalThis.__SC_WIRED=true;
 window.addEventListener('hashchange',draw);
 setInterval(()=>{if(mode==='props'&&!current?.id&&!document.hidden)refreshProps(current)},120000);
}
globalThis.__SC_BOOT=()=>{if(host())draw();};
__SC_BOOT();
async function refreshProps(r){
 const job=++queue;
 if(!r||Math.abs(Date.parse(r.day)-Date.parse(today()))>3*86400000)return;
 const pending=getGames(r).filter(g=>Date.now()-(cacheReports.get(key(g))?.at||0)>120000);
 async function run(){
  while(job===queue&&pending.length){
   const g=pending.shift(),id=key(g);
   try{
    const res=await fetch(api('/availability/'+g.league+'/'+g.date+'?game='+encodeURIComponent(id)),{signal:AbortSignal.timeout(21000)});
    if(!res.ok)continue;
    const live=await res.json();if(!Array.isArray(live.sides))continue;
    if(live.updated||live.bout||!cacheReports.has(id))cacheReports.set(id,{at:Date.now(),live});
   }catch{}
  }
 }
 await Promise.all(Array.from({length:4},run));
 if(job===queue)fixturesView(r);
}
