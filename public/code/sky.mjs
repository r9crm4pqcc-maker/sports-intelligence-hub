// JPL approximate elements and rates, J2000. Approximate geocentric tropical positions.
// https://ssd.jpl.nasa.gov/planets/approx_pos.html, table 1. The lunar series is truncated.
const el=[
 [1.00000261,.01671123,-.00001531,100.46457166,102.93768193,0,.00000562,-.00004392,-.01294668,35999.37244981,.32327364,0],
 [.38709927,.20563593,7.00497902,252.25032350,77.45779628,48.33076593,.00000037,.00001906,-.00594749,149472.67411175,.16047689,-.12534081],
 [1.52371034,.0933941,1.84969142,-4.55343205,-23.94362959,49.55953891,.00001847,.00007882,-.00813131,19140.30268499,.44441088,-.29257343],
 [5.202887,.04838624,1.30439695,34.39644051,14.72847983,100.47390909,-.00011607,-.00013253,-.00183714,3034.74612775,.21252668,.20469106],
 [9.53667594,.05386179,2.48599187,49.95424423,92.59887831,113.66242448,-.0012506,-.00050991,.00193609,1222.49362201,-.41897216,-.28867794],
 [.72333566,.00677672,3.39467605,181.9790995,131.60246718,76.67984255,.0000039,-.00004107,-.0007889,58517.81538729,.00268329,-.27769418]
];
const labels='Aries Taurus Gemini Cancer Leo Virgo Libra Scorpio Sagittarius Capricorn Aquarius Pisces'.split(' ');
const rad=Math.PI/180,sin=x=>Math.sin(x*rad),cos=x=>Math.cos(x*rad),wrap=x=>(x%360+360)%360;
const sign=v=>labels[Math.floor(wrap(v)/30)];
function orbital(i,t){
 const [a,e,I,L,P,N]=el[i].slice(0,6).map((v,j)=>v+el[i][j+6]*t);
 const M=wrap(L-P)*rad;
 let E=M;for(let j=0;j<7;j++)E-=(E-e*Math.sin(E)-M)/(1-e*Math.cos(E));
 const u=a*(Math.cos(E)-e),v=a*Math.sqrt(1-e*e)*Math.sin(E);
 const x=cos(P-N)*u-sin(P-N)*v,y=(sin(P-N)*u+cos(P-N)*v)*cos(I);
 return [x*cos(N)-y*sin(N),x*sin(N)+y*cos(N)];
}
function longitude(n,i){
 const [x,y]=orbital(0,n/36525),[a,b]=i?orbital(i,n/36525):[0,0];
 return wrap(Math.atan2(b-y,a-x)/rad+1.397*n/36525);
}
function moon(n){
 const l=218.31645+13.17639648*n,m=134.9634+13.064993*n,d=297.8502+12.190749*n,s=357.5291+.98560028*n,f=93.2721+13.22935*n;
 return wrap(l+6.289*sin(m)+1.274*sin(2*d-m)+.658*sin(2*d)+.214*sin(2*m)-.186*sin(s)-.114*sin(2*f)+.059*sin(2*d-2*m)+.057*sin(2*d-s-m)+.053*sin(2*d+m)+.046*sin(2*d-s)+.041*sin(m-s)-.035*sin(d)-.031*sin(s+m));
}
const days=stamp=>Date.parse(stamp)/86400000-10957.5;
export function solar(date){return sign(longitude(days(date+'T12:00Z'),0))}
export function sky(g){
 const n=days(g.stamp||g.date+'T12:00:00Z');
 const sun=longitude(n,0),luna=moon(n),angle=wrap(luna-sun);
 const age=angle/360*29.5306;
 const phase=['New moon','Waxing crescent','First quarter','Waxing gibbous','Full moon','Waning gibbous','Last quarter','Waning crescent'][Math.floor((angle+22.5)/45)%8];
 const retro=wrap(longitude(n+.5,1)-longitude(n-.5,1))>180;
 const pos={Sun:sun,Moon:luna,Mercury:longitude(n,1),Mars:longitude(n,2),Jupiter:longitude(n,3),Saturn:longitude(n,4)};
 const aspects=[],arr=Object.entries(pos);
 for(const [i,[a,x]]of arr.entries())for(const [b,y]of arr.slice(i+1)){
  const distance=180-Math.abs(wrap(x-y)-180);
  for(const [deg,name]of [[0,'conjunct'],[60,'sextile'],[90,'square'],[120,'trine'],[180,'opposite']])if(Math.abs(distance-deg)<3)aspects.push(a+' '+name+' '+b);
 }
 return {phase,age:Math.floor(age)+1,light:Math.round((1-cos(angle))*50)+'%',retro,aspects,
  angles:arr.map(([k,v])=>[k,sign(v)+' '+(v%30).toFixed(1)+'°'])};
}
export function cueSky(g){
 const n=days(g.stamp||g.date+'T12:00:00Z');
 const sun=longitude(n,0),luna=moon(n),angle=wrap(luna-sun);
 const node=Math.min(wrap(93.2721+13.22935*n),Math.abs(wrap(93.2721+13.22935*n)-180),360-wrap(93.2721+13.22935*n));
 const near=angle<10||angle>350||Math.abs(angle-180)<10;
 let lunar=null;
 if(near&&node<12)lunar='Eclipse';
 else if(angle<10||angle>350)lunar='New moon';
 else if(Math.abs(angle-180)<10)lunar='Full moon';
 return {season:sign(sun)+' season',saturn:sign(longitude(n,4)),venus:sign(longitude(n,5)),moon:lunar};
}
const branches='Rat Ox Tiger Cat Dragon Snake Horse Goat Monkey Rooster Dog Pig'.split(' ');
const windows=['Dec 6–Jan 5','Jan 6–Feb 5','Feb 6–Mar 5','Mar 6–Apr 5','Apr 6–May 5','May 6–Jun 5','Jun 6–Jul 5','Jul 6–Aug 5','Aug 6–Sep 5','Sep 6–Oct 5','Oct 6–Nov 5','Nov 6–Dec 5'];
export function cueMonth(date){
 if(!date||!/^\d{4}-\d{2}-\d{2}$/.test(date))return null;
 const [,m,d]=date.split('-').map(Number);
 let month=d>=6?m:m-1;
 if(month<=0)month=12;
 const idx=month%12;
 return {animal:branches[idx],window:windows[idx],label:branches[idx]+' · '+windows[idx]};
}
export function dayStem(date){
 const n=Math.round(Date.parse(date)/86400000);
 return ['Wood','Fire','Earth','Metal','Water'][Math.floor(((n+7)%10+10)%10/2)];
}
const hours='Rat Ox Tiger Cat Dragon Snake Horse Goat Monkey Rooster Dog Pig'.split(' ');
export function hour(clock){return clock?hours[Math.floor((parseInt(clock,10)+1)/2)%12]:null}
export function monthBranch(stamp,date){
 const month=Math.floor(wrap(longitude(days(stamp||date+'T12:00:00Z'),0)-315)/30);
 const y=+date.slice(0,4)-Number(date.slice(5,7)<='02'&&month>=10);
 return ['Wood','Fire','Earth','Metal','Water'][Math.floor((2*((y-4)%5)+2+month)%10/2)]+' '+hours[(month+2)%12];
}
