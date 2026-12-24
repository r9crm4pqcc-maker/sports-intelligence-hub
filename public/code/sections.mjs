import {matrix}from './year-dates.mjs';
import {teamMark,esc as e,fmt}from './graphics.mjs';
import {compat,cueHold,cueLucky}from './model.mjs';
const short=d=>'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[+d.slice(0,2)-1]+' '+Number(d.slice(3));
function matches(o,date){
 return [...new Set([...(o.special||[]),...Object.entries(matrix[o.date]||{}).filter(([,v])=>v.includes(date.slice(5))).map(([k])=>k)])];
}
function actors(v){return [...v.sides.flatMap(s=>[s.t,s.p,...s.players,...s.people]),v.city,v.venue].filter(o=>o?.date)}
export function dates(v,all=false){
 const group=actors(v);
 if(!all){
  const active=group.flatMap(t=>matches(t,v.date).map(k=>`<span class="${['Fatal Attraction','Challenging'].includes(k)?'warn':''}"><b>${e(k)}</b> · ${e(t.name)}</span>`));
  return active.length?`<div class="alertday"><small>Game-day dates</small>${active.join('')}</div>`:'';
 }
 const rows=group.filter(t=>matrix[t.date]).map(t=>`<h3>${e(t.name)}</h3>${Object.entries(matrix[t.date]).map(([k,a])=>`<div class="annual"><b>${e(k)}</b><p>${a.map(d=>`<span class="${d===v.date.slice(5)?'today':''}">${short(d)}</span>`).join(' · ')}</p></div>`).join('')}`);
 return rows.length?`<details data-preserve="annual" class="panel yearlist"><summary>All-year dates <span>${rows.length} profiles</span></summary>${rows.join('')}</details>`:'';
}
export function pair(g,v){
 return `<div class="compare">${v.sides.map((s,i)=>{
 const p=s.t||s.p;
 const hold=n=>cueHold(n)||'—';
 const raw=[['Path',p?.date?[...p.date].reduce((n,c)=>n+(+c||0),0):p?.L],['Day',p?.S],['PY',p?.Y],['PM',p?.M]];
 const lucky=p?.date?cueLucky(p.date):null;
 return `<article class="panel"><small>${g.league==='UFC'?'Fighter':i?'Home':'Away'}</small><div class="clubname">${teamMark(s.t,s.name,g.league,g.logos?.[i],i)}<h3>${e(s.name)}</h3></div>
 <div class="energy">${raw.slice(0,2).map(([title,n])=>`<div><span>${title}</span><b>${e(String(hold(n)))}</b></div>`).join('')}<div><span>Lucky</span><b>${e(lucky?String(lucky):'—')}</b></div>${raw.slice(2).map(([title,n])=>`<div><span>${title}</span><b>${e(String(hold(n)))}</b></div>`).join('')}</div></article>`;
 }).join('')}</div><p class="legend">Life Path · Birth day · Lucky · Personal year / month. A 2 is read as 11.</p>`;
}
export function tabs(core,zodiac,stadium){
 return `<div class="decodeTabs"><nav class="switcher" aria-label="Game details">${['Numerology','Chinese zodiac','Sky & venue'].map((n,i)=>`<button aria-pressed="${i===0}" data-tab="${i}">${n}</button>`).join('')}</nav>
 ${[core,zodiac,stadium].map((html,i)=>`<div data-pane="${i}" ${i?'hidden':''}>${html}</div>`).join('')}</div>`;
}
export function setTab(root,index){
 for(const t of root.querySelectorAll('[data-tab]'))t.setAttribute('aria-pressed',String(t.dataset.tab===index));
 for(const el of root.querySelectorAll('[data-pane]'))el.hidden=el.dataset.pane!==index;
}
export function support(v,c){
 if(!c.winner||c.formOnly)return null;
 const net=v.sides.map(s=>[s.t,s.p].filter(t=>t?.L).flatMap(t=>[t.L,t.S,t.Y,t.M].filter(Boolean)).map(k=>compat(k,v.day)+compat(k,v.other)));
 if(!net[0].length||net[0].length!==net[1].length)return null;
 const n=net.map(arr=>arr.reduce((a,b)=>a+b,0));
 const alignment=Math.sign(n[0]-n[1]),form=Math.sign(v.form.reduce((a,r)=>a+r.sign,0));
 const conflict=(alignment&&alignment!==c.winner)||(form&&form!==c.winner);
 const title=conflict?'Signals disagree':!alignment?'Even on date matches':form?'Date and form agree':'Date support only';
 return {pass:conflict||!alignment,html:`<div class="support"><b>${title}</b><span>Net date matches &nbsp; ${n.join(' / ')}${v.form.length?' · '+(form?'Form favors '+e(v.sides[form===1?0:1].name):'Form even'):''}</span></div>`};
}
