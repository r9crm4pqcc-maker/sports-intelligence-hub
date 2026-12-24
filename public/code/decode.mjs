import {tabs}from './sections.mjs';
import {prepareGame,availabilityHTML}from './availability.mjs';
import {inspect,relation,red,compat,cueHold,cueLucky,luckyFlip,luckyMarks} from './model.mjs';
import {cueSky,cueMonth,hour} from './sky.mjs';
import {solar} from './sky.mjs';
import {localClock}from './schedule.mjs';
import {badge,esc as e,fmt,clock,icon}from './graphics.mjs';
const kv=pairs=>`<dl>${pairs.filter(([,v])=>v!=null&&v!=='').map(([k,v])=>`<div><dt>${e(k)}</dt><dd>${e(v)}</dd></div>`).join('')}</dl>`;
const section=(label,content)=>content?`<section class="section"><h2>${e(label)}</h2>${content}</section>`:'';
const panel=(title,txt,body)=>`<article class="panel"><small>${e(title)}</small><h3>${e(txt)}</h3>${body}</article>`;
const grid=arr=>`<div class="grid">${arr.filter(Boolean).join('')}</div>`;
const labels=v=>v.map(z=>z.trim()).filter(Boolean).join(' · ');
const branch=s=>String(s||'').split(' ').at(-1)||'';
const show=n=>{const v=cueHold(n);return v?String(v):null};
const bond=r=>r==='Clash'?'Enemy':r==='Trine'?'Trine':r==='Same sign'||r==='Harmony'?'Friend':r?'Neutral':null;
const link=(s,t)=>s&&t?bond(relation(branch(s),branch(t))):null;
const westEl={Aries:'Fire',Leo:'Fire',Sagittarius:'Fire',Taurus:'Earth',Virgo:'Earth',Capricorn:'Earth',Gemini:'Air',Libra:'Air',Aquarius:'Air',Cancer:'Water',Scorpio:'Water',Pisces:'Water'};
const western=date=>{if(!date)return null;const s=solar(date);return s?s+(westEl[s]?' · '+westEl[s]:''):null};
const life=date=>date?cueHold([...date].reduce((s,c)=>s+(+c||0),0)):0;
const letter=(code,key)=>code?.[key]?show(red(code[key])):null;
function lucky(o){
 if(!o?.date)return null;
 const n=cueLucky(o.date);
 const rev=luckyFlip(n);
 return rev&&rev!==n?n+' · reverse '+rev:String(n);
}
function nums(o,day){
 if(!o)return [];
 const path=o.date?life(o.date):cueHold(o.L);
 return [path,cueHold(o.S),o.date?cueHold(cueLucky(o.date)):0,cueHold(o.Y),cueHold(o.M),o.nameCode?cueHold(red(o.nameCode.initial)):0,o.nameCode?.vowel?cueHold(red(o.nameCode.vowel)):0].filter(Boolean);
}
function numScore(people,day,date){
 return people.filter(Boolean).reduce((s,p)=>s+nums(p,day).reduce((a,n)=>a+compat(n,cueHold(day)),0)+(p.date?luckyMarks(cueLucky(p.date),date).length:0),0);
}
function yearPoints(animal,game){
 const r=relation(branch(animal),branch(game));
 if(r==='Clash')return -2;
 if(r==='Same sign')return 2;
 if(r==='Trine'||r==='Harmony')return 1;
 return 0;
}
function lightPoints(animal,other){
 const r=relation(branch(animal),branch(other));
 if(r==='Clash')return -1;
 if(r==='Same sign'||r==='Trine'||r==='Harmony')return 1;
 return 0;
}
function staff(side){
 return (side.people||[]).filter(p=>p.roles?.some(r=>r==='coach'||r==='owner'));
}
function profile(o,label,v,kind,teamAnimal){
 if(!o)return '';
 const month=o.date?cueMonth(o.date):null;
 const born=kind==='player'||kind==='coach';
 const when=o.date?fmt(o.date):null;
 const rows=[
  [born?'Born':kind==='stadium'?'Opened':'Founded',when],
  ['Life Path',o.date?show(life(o.date)):show(o.L)],
  ['Birth day',show(o.S)],
  ['Lucky',lucky(o)],
  ['Lucky on this date',o.date?luckyMarks(cueLucky(o.date),v.date).join(' · '):null],
  ['Personal year',show(o.Y)],
  ['Personal month',o.monthHold?show(o.M)+' · held through '+o.monthHold:show(o.M)],
  ['Chinese year',o.animal||null],
  ['Chinese month',month?.label],
  ['First letter',o.nameCode?.first?o.nameCode.first+' · '+letter(o.nameCode,'initial'):null],
  ['First vowel',o.nameCode?.firstVowel?o.nameCode.firstVowel+' · '+letter(o.nameCode,'vowel'):null],
 ];
 if(born)rows.push(['Sun sign',western(o.date)],['Against the team',link(o.animal,teamAnimal)]);
 else if(kind==='team')rows.push(['Against the game year',link(o.animal,v.animal)]);
 return panel(label,o.name,kv(rows)+(o.date?'':`<p class="note">Full date unavailable. Birth or founding cycles are omitted.</p>`));
}
function gameInfo(g,v){
 const [y,m,d]=g.date.split('-').map(Number);
 const yr=[...String(y)].reduce((s,c)=>s+(+c||0),0);
 const month=cueHold(cueHold(yr)+m);
 const primary=show(v.day);
 const secondary=show(d);
 return section('Game energies',grid([
  panel('Numerology',fmt(g.date,{weekday:'long',month:'long',day:'numeric'}),kv([
   ['Universal day',primary],
   ['Day of month',secondary],
   ['Universal month',show(month)],
   ['Universal year',show(yr)],
  ])+`<p class="note">Universal Day is primary. The day-of-month number is secondary, where a number lands on it. 28 and the masters 11, 22 and 33 stay whole. A 2 is read as 11.</p>`),
 ]));
}
function chinese(g,v){
 const month=cueMonth(g.date);
 const hourAnimal=v.zHour;
 const cards=v.sides.map((s,i)=>{
  const who=s.t;
  if(!who)return '';
  const people=[s.p,...staff(s)].filter(Boolean);
  return panel(i?'Home':'Away',s.name,kv([
   ['Year sign',who.animal],
   ['Against the game year',link(who.animal,v.animal)],
   ['Own sign',branch(who.animal)&&branch(who.animal)===branch(v.animal)?'Dominant year':null],
   ['Game month',link(who.animal,month?.animal)],
   ['Kickoff hour',link(who.animal,hourAnimal)],
  ])+people.map(p=>`<div class="sub">${e(p.name)}</div>${kv([['Year sign',p.animal],['Against the team',link(p.animal,who.animal)],['Chinese month',p.date?cueMonth(p.date).label:null]])}`).join(''));
 });
 return section('Chinese zodiac',grid([
  panel('The game',branch(v.animal)+' year',kv([
   ['Game year',v.animal],
   ['Chinese month',month?.label],
   ['Kickoff hour',hourAnimal],
  ])+`<p class="note">Enemy years are the strongest signal, and the effect is lopsided. Months run from the 6th to the 5th. The hour is the deeper pillar.</p>`),
  ...cards,
 ]));
}
function skyPanel(g){
 const s=cueSky(g);
 return section('Sky',grid([
  panel('Light touch',s.season,kv([
   ['Sun season',s.season],
   ['Saturn',s.saturn],
   ['Venus',s.venus],
   ['Moon',s.moon||'Not a new moon, full moon, or eclipse'],
  ])+`<p class="note">Western is last. If it conflicts with the numbers, numerology wins.</p>`),
 ]));
}
function readout(v,g){
 if(g.league==='UFC'&&/cancel|postpon|withdraw|scrapp/i.test(g.live?.bout||g.bout||''))return '<div class="read"><h2>Bout unavailable</h2></div>';
 const day=v.day;
 const month=cueMonth(g.date)?.animal;
 const scores=v.sides.map(s=>{
  const people=[s.t,s.p,...staff(s)];
  const numbers=numScore(people,day,g.date);
  const chinese=yearPoints(s.t?.animal,v.animal)+lightPoints(s.t?.animal,month)+lightPoints(s.t?.animal,v.zHour);
  return {name:s.name,numbers,chinese};
 });
 const num=Math.sign(scores[0].numbers-scores[1].numbers);
 const chi=Math.sign(scores[0].chinese-scores[1].chinese);
 let winner=num||chi||0;
 let layer=num?'Numerology':chi?'Chinese signs':'Level';
 const side=winner?scores[winner===1?0:1].name:'Pass';
 const clash=num&&chi&&num!==chi;
 const lines=[
  'Numerology is read first, then Chinese signs, then Western.',
  clash?`Chinese signs point to ${scores[chi===1?0:1].name}. Numerology wins.`:layer==='Chinese signs'?'The numbers are level, so the Chinese signs decide it.':'',
  'This reads the energy of the matchup. It is not a calibrated predictor.',
 ].filter(Boolean);
 return `<div class="read"><div><small>${e(layer)}</small><h2>${e(side)}</h2>
 <p>${e('Numerology '+scores.map(s=>s.numbers).join(' / ')+' · Chinese '+scores.map(s=>s.chinese).join(' / '))}</p></div>
 <div class="tally">${scores.map((s,i)=>`<div>${badge(v.sides[i].t,s.name,i)}<b>${s.numbers}</b></div>`).join('')}<small>Numerology first</small></div></div>
 <p class="scope">${e(lines.join(' '))}</p>`;
}
export function decode(g,back){
 g=prepareGame(g);
 const v=inspect(g),fight=g.league==='UFC';
 v.zHour=hour(localClock(g));
 const profiles=(fn)=>grid(v.sides.map(fn));
 const qbs=v.sides.some(z=>z.p)?section(fight?'Fighters':'Quarterbacks',profiles((z,i)=>profile(z.p,fight?'Fighter':(i?'Home':'Away')+' · QB',v,'player',z.t))):'';
 const roles=v.sides.flatMap(s=>staff(s).map(t=>profile(t,(t.roles.includes('owner')?'Owner':'Coach')+' · '+s.name,v,'coach',s.t)));
 const venue=[profile(v.city,'Host city',v,'city'),profile(v.venue,'Venue',v,'stadium')].filter(Boolean);
 const core=gameInfo(g,v)+section('Teams',profiles((z,i)=>profile(z.t,i?'Home':'Away',v,'team')))+qbs+(roles.length?section('Coach and owner',grid(roles)):'');
 const place=skyPanel(g)+(venue.length?section('Host city and venue',grid(venue)):'')+section('Kickoff',grid([panel('Clock',v.venue?.name||g.venue||g.city||'Venue pending',kv([['Local start',localClock(g)?clock(localClock(g)):'Unconfirmed'],['Central time',clock(g.time)],['Chinese hour',v.zHour]]))]));
 return `<div class="decode"><a class="back" href="${e(back)}">${icon('All')} Games</a>
 <div class="center"><div class="kicker">${icon(g.league)} ${e(g.competition)}${g.division?' · '+e(g.division):''}</div>
 <h1>${e(g.a)} <em>${fight?'vs':'@'}</em> ${e(g.b)}</h1>
 <p>${e(labels([fmt(g.date),g.segment||'',clock(g.time)+(g.time?' CT':''),v.venue?.name||v.city?.name||'']))}</p></div>
 ${readout(v,g)}
 ${availabilityHTML(g)}
 ${tabs(core,chinese(g,v),place)}
 ${g.source&&/^https:\/\//.test(g.source)?`<a class="source" target="_blank" rel="noopener noreferrer" href="${e(g.source)}">Schedule source</a>`:''}</div>`;
}
