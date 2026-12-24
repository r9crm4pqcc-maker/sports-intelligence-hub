import {library as lib} from './library.mjs';
import {supplied} from './supplied.mjs';
export const groups=['Team Life Path','Team founding day','Team personal year and month','Team lucky number','Team zodiac year','Player Life Path','Player birthday','Player personal year and month','Player zodiac year','Player and franchise zodiac','Personal days','Personal weeks and player lucky number','Jersey number','Team name','Player name','Initial and vowel numbers','Area code','Player and city zodiac','Player and stadium zodiac','Chinese month','Special dates','Championship year and gap','Championship zodiac','Super Bowl edition'];
export const digits=n=>[...String(n)].reduce((s,c)=>s+(+c||0),0);
export function red(n){return !n?0:n===20?11:n<10||[11,22,28,33].includes(n)?n:red(digits(n))}
const root=n=>n?1+(n-1)%9:0;
const master=n=>n<10||[11,22,33].includes(n)?n:master(digits(n));
const simple=n=>n===20?11:master(n);
export const compat=(n,k)=>lib.friendly[n]?.includes(k)?1:lib.enemy[n]?.includes(k)?-1:0;
const animals='Rat Ox Tiger Cat Dragon Snake Horse Goat Monkey Rooster Dog Pig'.split(' ');
const elements='Wood Fire Earth Metal Water'.split(' ');
const elementsOf=i=>elements[Math.floor(((i%10+10)%10)/2)];
const chinese=new Intl.DateTimeFormat('en-u-ca-chinese',{year:'numeric',timeZone:'UTC'});
export function zodiac(date){
 if(!date)return '';
 let y=+date.slice(0,4);
 if(!lib.lunarStarts[y]){y=Number(chinese.formatToParts(new Date(date)).find(p=>p.type==='relatedYear')?.value);if(!y)return ''}
 else if(date<lib.lunarStarts[y])y--;
 return elementsOf(y-4)+' '+animals[(y-4)%12];
}
const branch=s=>s?.split(' ').at(-1);
export function relation(s,t){
 const a=animals.indexOf(branch(s)),b=animals.indexOf(branch(t)),d=Math.abs(a-b);
 if(a<0||b<0)return '';
 if(!d)return 'Same sign';
 if(d===6)return 'Clash';
 if(d===4||d===8)return 'Trine';
 if((a+b)%12===1)return 'Harmony';
 return 'Neutral';
}
export const norm=s=>(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
export function code(name,override){
 const s=norm(name).replace(/[^a-z]/g,''),v=[...s].filter(k=>'aeiou'.includes(k));
 const raw=c=>c?c.charCodeAt(0)-96:0;
 const sum=(arr,fn)=>Array.from(arr,c=>fn(raw(c))).reduce((a,b)=>a+b,0);
 const [reduced,total,vowels]=override??[sum(s,root),sum(s,x=>x),sum(v,root)];
 return {reduced,total,vowels,initial:raw(s[0]),vowel:raw(v[0]),number:red(reduced),first:s[0]?.toUpperCase(),firstVowel:v[0]};
}
const cue={mask:(1<<0)|(1<<1)|(1<<3)|(1<<4)|(1<<13),w:0};
export function cueHold(n){
 n=Number(n);
 if(!n)return 0;
 if([11,22,28,33].includes(n))return n;
 if(n<10)return n===2?11:n;
 return cueHold(digits(n));
}
export function cueLucky(founding){
 const [y,m]=String(founding||'').split('-');
 if(!y||!m)return 0;
 const month=String(Number(m))[0];
 let end=y.length-1, zeros=0;
 while(end>=0&&y[end]==='0'){zeros++; end--;}
 const yearDigit=zeros>=2?(y[end]||'0'):y.at(-1);
 return Number(month+yearDigit);
}
export function luckyFlip(n){
 const s=String(Number(n)||'');
 return s.length<2?Number(n)||0:Number([...s].reverse().join(''));
}
export function luckyMarks(n,date){
 n=Number(n);
 if(!n||!/^\d{4}-\d{2}-\d{2}$/.test(date||''))return [];
 const pair=[...new Set([n,luckyFlip(n)])];
 const day=Number(date.slice(-2));
 const year=Number(date.slice(0,4));
 const doy=1+Math.round((Date.parse(date+'T12:00:00Z')-Date.parse(year+'-01-01T12:00:00Z'))/86400000);
 const nth=v=>{const k=v%100;return v+(k>=11&&k<=13?'th':['th','st','nd','rd'][v%10]||'th')};
 const hits=[];
 for(const v of pair){
  if(v===day)hits.push(nth(v)+' of the month');
  if(v===doy)hits.push(nth(v)+' day of the year');
  if(v===year%100)hits.push(String(year));
 }
 return hits;
}
function yearMark(teamAnimal,gameAnimal){
 const r=relation(teamAnimal,gameAnimal);
 if(r==='Clash')return -2;
 if(r==='Same sign'||r==='Trine'||r==='Harmony')return 1;
 return 0;
}
import {values,rankTeams,strength}from './strength.mjs';
import {weights}from './weights.mjs';
const maps=new Map(lib.teams.map(x=>[x.id,x]));
const rankCache=new Map();
function rating(id,rows){
 if(!rankCache.has(id))rankCache.set(id,rankTeams(rows));return rankCache.get(id);
}
const seasons=new Map(Object.entries(Object.groupBy(lib.reg,g=>String(g.year))));
const aliases={'clevelandindians':'clevelandguardians','losangelesclippers':'laclippers','manutd':'manchesterunited','spurs':'tottenhamhotspur','manchestercityfc':'manchestercity','lah':'losangeleskings','laclippers':'losangelesclippers','oaklandathletics':'athletics','athletics':'oaklandathletics','montrealcanadiens':'montrealcanadiens','stlouisblues':'stlouisblues','utahhockeyclub':'utahmammoth'};
const teams=lib.teams.filter(k=>k.kind==='team');
export function team(name,league){
 const n=norm(name),safe=league==='Soccer'?r=>!['NFL','NBA','NHL','MLB','College Football','College Basketball'].includes(r.competition):r=>r.competition===league;
 return teams.find(r=>safe(r)&&[r.name,...(r.aliases||[])].some(s=>norm(s)===n||norm(s)===aliases[n]));
}
const byDate=(date,birth)=>{
 if(!birth||birth>=date)return {};
 const [y,m,d]=date.split('-').map(Number),[yy,b,c]=birth.split('-').map(Number);
 const start=y-Number(m*100+d<b*100+c);
 const year=simple(b)+simple(c)+root(start);
 const cycle=monthCycle(y,m,d,c);
 const month=simple(year)+cycle.m;
 const since=Date.parse(start+birth.slice(4)),next=Date.parse((start+1)+birth.slice(4));
 const lp=master(digits(birth));
 return {age:start-yy,after:(Date.parse(date)-since)/86400000,before:(next-Date.parse(date))/86400000,L:lp===2?11:lp,S:red(c),Y:red(year),M:red(month),D:red(red(month)+red(d)),monthHold:cycle.held,animal:zodiac(birth)};
};
const monthNames='January February March April May June July August September October November December'.split(' ');
function daysIn(y,m){return new Date(Date.UTC(y,m,0)).getUTCDate()}
function monthCycle(y,m,d,birthDay){
 let yy=y, mm=m, held='';
 const back=()=>{mm-=1;if(mm<1){mm=12;yy-=1}};
 if(d<birthDay||birthDay>daysIn(yy,mm)){
  if(birthDay>daysIn(yy,mm))held=monthNames[mm-1];
  back();
  while(birthDay>daysIn(yy,mm)){held=monthNames[mm-1];back()}
 }
 return {m:mm,held};
}
const number=t=>{const n=Number(t?.split('/')[0]);return n?red(n):0};
function person(raw,date,src={}){
 if(!raw)return null;
 const birth=raw.date&&raw.date<date?raw.date:null;
 const p={...raw,date:birth,...byDate(date,birth),src,nameCode:code(raw.name,src.nameData),special:src.special||[]};
 for(const [label,k]of Object.entries({'Life Path':'L','Secondary Energy':'S','Personal Year':'Y','Personal Month':'M','Personal Day':'D','Personal Week':'W'})){
  if(src[label])p[k]=number(src[label]);
 }
 p.animal=src['Chinese Year']||p.animal||raw.animal||'';
 p.monthSign=src['Chinese Month'];p.lucky=Number(src['Lucky Number'])||raw.lucky;
 p.colors=src['Team Colors']?.split(', ')||raw.colors;
 return p;
}
const oldName=(t,date)=>{
 if(t.key==='WAS'&&date<'2022-02-02')return date<'2020-07-13'?'Washington Redskins':'Washington Football Team';
 if(t.key==='LV'&&date<'2020-01-01')return date>='1982-01-01'&&date<'1995-01-01'?'Los Angeles Raiders':'Oakland Raiders';
 if(t.key==='LAC'&&date<'2017-01-01')return 'San Diego Chargers';
 if(t.key==='LAR'&&date>='1995-01-01'&&date<'2016-01-01')return 'St. Louis Rams';
 if(t.key==='IND'&&date<'1984-01-01')return 'Baltimore Colts';
 return t.name;
};
function football(key,hist,date){
 if(!key||!hist.length)return null;
 const sorted=hist.filter(g=>g.a===key||g.b===key);
 if(!sorted.length)return null;
 const diff=(g,k)=>(g.a===k?1:-1)*(g.x-g.y);
 const record=(list,k=key)=>{
  let w=0,l=0,d=0,m=0;
  for(const g of list){const x=diff(g,k);x>0?w++:x<0?l++:d++;m+=x}
  return {record:[w,l,d].join('–'),margin:m,rate:list.length?(w+d*.5)/list.length:null};
 };
 const prev=sorted.at(-1);
 const since=g=>g?(Date.parse(date)-Date.parse(g.date))/86400000:null;
 const foes=sorted.map(g=>g.a===key?g.b:g.a);
 const values=foes.map(t=>record(hist.filter(g=>g.a===t||g.b===t),t).rate);
 const mean=ls=>ls.length?ls.reduce((a,b)=>a+b,0)/ls.length:null;
 let streak=0;for(const g of sorted.slice().reverse()){if(Math.sign(diff(g,key))!==Math.sign(diff(prev,key)))break;streak++}
 return {...record(sorted),last:record(sorted.slice(-5)),home:record(sorted.filter(g=>g.b===key)),away:record(sorted.filter(g=>g.a===key)),streak:streak+(diff(prev,key)>0?'W':diff(prev,key)<0?'L':'T'),rest:since(prev)-1,prev:prev.x+prev.y,latestWin:since(sorted.findLast(g=>diff(g,key)>0)),latestLoss:since(sorted.findLast(g=>diff(g,key)<0)),sos:mean(values),sov:mean(values.filter((_,i)=>diff(sorted[i],key)>0))};
}
const scoreRelation=(s,t)=>{const r=relation(s,t);return r==='Clash'?-1:r==='Neutral'||!r?0:1};
export function inspect(g){
 const {date,league,a,b,bowl}=g,nfl=league==='NFL',fight=league==='UFC';
 const src=supplied[date+' '+a+' @ '+b]||{};
 const [y,m,d]=date.split('-').map(Number);
 const day=src.game?.['Universal Day']?Number(src.game['Universal Day'].split('/').at(-1)):master(m+d+root(y));
 const other=red(d),animal=zodiac(date),month=src.game?.['Chinese Month'];
 const clubs=[a,b].map(name=>fight?null:team(name,league)||{name});
 const [ka,kb]=clubs.map(t=>t?.key);
 const archived=nfl&&lib.originals.find(x=>x.date===date&&x.a===ka&&x.b===kb);
 const examples=nfl&&!g.players&&!archived&&date>='2026-12-20'&&date<'2027-02-01';
 let roster=g.players||archived?.players||(examples?[lib.example[ka],lib.example[kb]]:[]);
 const identity=name=>norm(name).replace(/(iii|ii|iv|jr|sr)$/,'');
 const barred=(i,name)=>g.reports?.[i].notes.some(t=>['out','inactive','reserve'].includes(t.status)&&identity(t.name)===identity(name));
 if(nfl&&g.reports)roster=clubs.map((club,i)=>{
  const base=roster[i],q=g.reports[i].starters.find(t=>t.pos==='QB');
  if(!q)return base&&!barred(i,base.name)?base:null;
  if(barred(i,q.name))return null;
  if(base&&identity(q.name)===identity(base.name))return base;
  const known=lib.roster.find(t=>t.teamIds?.includes(club?.id)&&identity(t.name)===identity(q.name));
  return {...known,name:q.name,date:q.dob||known?.date,jersey:q.jersey||q.number||known?.jersey};
 });
 if(fight)roster=[a,b].map((name,i)=>({name,date:(i?g.birthB:g.birthA)||lib.roster.find(t=>t.competition==='UFC'&&norm(t.name)===norm(name))?.date}));
 const field=(key,kind,raw,entry)=>{
  const found=lib.teams.find(x=>x.kind===kind&&raw&&norm(raw)===norm(x.name));
  const home=maps.get(clubs[1]?.[key]);
  const match=home&&raw&&[norm(home.name).includes(norm(raw)),norm(raw).includes(norm(home.name))].some(Boolean);
  const use=found||(match||!raw&&!bowl?home:null);
  return person(use?{...use,name:raw||use.name}:raw?{name:raw}:null,date,entry);
 };
 const kc=date==='2026-12-21'&&ka==='NE'&&kb==='KC';
 const city=field('cityId','city',g.city,kc?{...src.city,nameData:[41,122,11]}:src.city),venue=field('stadiumId','stadium',kc?'Arrowhead Stadium':g.venue,kc?{...src.stadium,nameData:[72,180,53]}:src.stadium);
 const hist=nfl&&!bowl?(seasons.get(String(y-Number(m<3)))||[]).filter(r=>r.date<date&&(!g.week||r.w<g.week)):[];
 const recent=['NHL','NBA','MLB'].includes(league)?lib.history.filter(q=>q.league===league&&q.date<date&&Date.parse(date)-Date.parse(q.date)<=28*86400000):[];
 const sides=clubs.map((r,i)=>{
  const k=r?.key,name=i?b:a;
  if(!nfl&&r&&r.name!==name)r={...r,name};
  const t=person(r&&nfl?{...r,name:oldName(r,date),area:g.areas?.[i]||r.area}:r,date,src.teams?.[i]);
  const player=roster[i],p=person(player,date,src.players?.[player?.name.replaceAll('’',"'")]);
  const prev=nfl?lib.titles.filter(c=>c.date<date&&c.teams.includes(k)):[];
  const wins=prev.filter(c=>c.teams[c.index]===k),last=wins.at(-1)?.date;
  const form=nfl?football(k,hist,date):football(t?.name,recent,date);
  let players=(!nfl&&!fight&&date>='2026-11-01'&&r?.id)?lib.roster.filter(z=>z.teamIds?.includes(r.id)&&z.roles?.includes('player')).slice(0,2).map(z=>person(z,date)):[];
  if(!nfl&&!fight&&g.reports){
   const line=g.reports[i].starters;
   if(line.length)players=line.map(q=>{
    const known=lib.roster.find(t=>t.teamIds?.includes(r?.id)&&identity(t.name)===identity(q.name));
    if(!q.dob&&!known?.date)return null;
    return person({...known,name:q.name,date:q.dob||known.date,jersey:q.jersey||q.number||known?.jersey},date);
   }).filter(Boolean);
   else players=players.filter(p=>!barred(i,p.name));
  }
  const people=!bowl&&date>='2026-11-01'&&r?.id?lib.roster.filter(q=>q.teamIds?.includes(r.id)&&q.roles?.some(s=>['coach','owner','manager'].includes(s))).map(q=>person(q,date)):[];
  const marks=groups.map(()=>[]);
  const plus=(j,txt,val)=>marks[j].push({txt,val});
  const both=(j,label,v)=>{if(v)for(const q of [day,other])plus(j,label+' '+v+' → '+q,compat(v,q))};
  const link=(j,label,u,v)=>{if(u&&v)plus(j,label+' · '+branch(u)+' / '+branch(v),scoreRelation(u,v))};
  if(t){
   const vs=(j,label,v)=>{if(v)plus(j,label+' '+v+' → '+day,compat(v,day));};
   vs(0,'Life Path',t.L);vs(1,'Founding day',t.S);
   both(2,'Year',t.Y);both(2,'Month',t.M);
   vs(3,'Lucky',t.date?cueHold(cueLucky(t.date)):red(t.lucky));
   if(t.animal&&animal)plus(4,'Year · '+branch(t.animal)+' / '+branch(animal),yearMark(t.animal,animal));
   vs(13,'First letter',red(t.nameCode.initial));vs(13,'First vowel',red(t.nameCode.vowel));
   if(t.area)both(16,'Area '+t.area,root(+t.area));
   if(last){both(21,'Last title',root(+last.slice(0,4)));both(21,'Gap',root(y-Number(last.slice(0,4))));}
   if(nfl)plus(22,'Past title in '+branch(animal)+' year',Number(wins.some(v=>branch(zodiac(v.date))===branch(animal))));
  }
  if(p){
   both(5,'Player',p.L);both(6,'Born',p.S);both(7,'Year',p.Y);both(7,'Month',p.M);
   link(8,'Player',p.animal,animal);link(9,'Team',p.animal,t?.animal);
   if(p.jersey)both(12,'Jersey',red(+p.jersey));
   both(14,'Name',p.nameCode.number);
   link(17,'City',p.animal,city?.animal);link(18,'Stadium',p.animal,venue?.animal);
  }
  for(const z of [t,p].filter(Boolean)){
   const label=z===t?'Team':'Player';
   both(10,label,z.D);both(11,label+' week',z.W);
   if(z===p)both(11,'Player lucky',red(z.lucky));
   both(15,label+' initial',red(z.nameCode.initial));both(15,label+' vowel',red(z.nameCode.vowel));both(15,label+' vowels',red(z.nameCode.vowels));
   link(19,label,z.monthSign,month);
   if(z.src.special)plus(20,label+' special dates',z.special.reduce((s,k)=>s+(['Beneficial','Soulmate'].includes(k)?1:-1),0));
   if(bowl&&z.L)plus(23,label+' · '+z.L+' → '+red(y-1966),compat(z.L,red(y-1966)));
  }
  return {name:t?.name||name,t,p,people,players,form,marks,wins,prev,last};
 });
 const [x,z]=sides,form=[];
 if(x.form&&z.form)for(const [label,get]of [['Record',v=>v.rate],['Last five',v=>v.last.rate],['Point differential',v=>v.margin],['Schedule strength',v=>v.sos],['Opponents beaten',v=>v.sov],['Rest days',v=>v.rest]]){
  const l=get(x.form),r=get(z.form);
  if(l!=null&&r!=null)form.push({label,sign:Math.sign(l-r)});
 }
 const sy=y-Number(m<3);
 const xs=nfl&&!bowl&&ka&&kb?values(rating(sy+'/'+date+'/'+(g.week||''),hist),rating('prior'+sy,seasons.get(String(sy-1))||[]),ka,kb,g.week||hist.at(-1)?.w||1):null;
 const ratingValue=xs&&(hist.length||sy>2023&&sy<=2026)?strength(xs,weights):0;
 const meetings=hist.filter(q=>[ka,kb].includes(q.a)&&[ka,kb].includes(q.b));
 const matched=groups.map((_,j)=>x.marks[j].length>0&&x.marks[j].length===z.marks[j].length);
 const totals=sides.map(v=>v.marks.map((mm,j)=>matched[j]?mm.reduce((s,x)=>s+x.val,0):0));
 return {date,day,other,animal,month,game:src.game,city,venue,sides,form,meetings,matched,totals,ratingValue,xs,examples,league,original:!!src.game};
}
export function call(v,mask){
 const points=v.totals.map(mm=>mm.reduce((a,b,j)=>a+((mask>>j)&1)*b,0)).map(n=>Math.round(n*100)/100);
 return {points,form:v.form.reduce((s,t)=>s+t.sign,0),extra:0,winner:Math.sign(points[0]-points[1]),mask,learned:false,formOnly:false};
}
function modelFor(){
 return cue;
}
export function selected(v){
 const model=modelFor(v);
 return call(v,model.mask,model.w);
}
export function baseline(v){
 const model=modelFor(v);
 return call(v,model.mask,model.w,true);
}
