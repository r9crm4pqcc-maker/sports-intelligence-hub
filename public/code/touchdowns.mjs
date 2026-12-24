import {compat,red,digits}from './model.mjs';
const root=n=>n?1+(n-1)%9:0;
const soul=(n,t)=>n===11&&t===7||n===7&&t===11;
export function tdRead(s,calendar,links=[],usage=null){
 const {lp,personal,birth,jersey,month,lucky}=s,{day,dateNumber,second}=calendar;
 const raw=Number(birth.split('/')[0]),b=red(raw);
 const pd=Number(personal.split('/').at(-1)),whole=Number(personal.split('/')[0]);
 const primary=day,secondary=second;
 const targets=[...new Set([primary,secondary])];
 const soulPath=targets.find(t=>soul(lp,t));
 const flipped=raw>=10&&dateNumber>=10&&raw!==dateNumber&&String(raw).split('').reverse().join('')===String(dateNumber);
 const birthSoul=targets.find(t=>soul(b,t));
 const exactLP=targets.includes(lp);
 const hits=[],notes=[];
 const mirrorLucky=lucky>=10&&dateNumber>=10&&lucky!==dateNumber&&Number(String(lucky).split('').reverse().join(''))===dateNumber;
 if(mirrorLucky||lucky===dateNumber)hits.push('Lucky '+lucky+(mirrorLucky?' ↔ ':' = ')+dateNumber);
 if(targets.includes(month))hits.push('Personal month '+month+' matches '+(month===day?'day':'secondary'));
 if(soulPath)hits.push('LP '+lp+' ↔ '+soulPath+' soulmates');
 else if(exactLP)hits.push('LP '+lp+' matches '+(lp===day?'day':'secondary'));
 if(flipped)hits.push('Birthday '+raw+' ↔ '+dateNumber+' · both '+root(raw));
 else if(raw===dateNumber)hits.push('Birthday = '+raw);
 else if(birthSoul)hits.push('Birthday '+birth+' ↔ '+birthSoul+' soulmates');
 else if(targets.includes(b))hits.push('Birthday '+birth+' matches '+b);
 if(targets.includes(pd))hits.push('Personal day '+personal+' matches '+(pd===day?'day':'secondary'));
 if(jersey>0){
  if(jersey===dateNumber)hits.push('Jersey #'+jersey+' = date');
  else if(jersey===whole&&whole>9)hits.push('Jersey #'+jersey+' = personal day');
  else if(targets.includes(red(jersey)))hits.push('Jersey #'+jersey+' → '+red(jersey));
 }
 if(jersey>0&&root(jersey)!==root(secondary)&&[3,6,9].includes(root(jersey))&&[3,6,9].includes(root(secondary)))notes.push('Jersey #'+jersey+' · 3–6–9 family');
 if(!targets.includes(pd)&&[1,5,7].includes(root(pd))&&[1,5,7].includes(root(day)))notes.push('Personal '+personal+' · 1–5–7 family');
 const allies=targets.filter(t=>compat(lp,t)>0&&!soul(lp,t)&&lp!==t);
 const clash=targets.filter(t=>compat(lp,t)<0);
 if(allies.length)notes.push('LP '+lp+' friendly with '+allies.join(' and '));
 if(clash.length)notes.push('LP '+lp+' clashes with '+clash.join(' and '));
 const same=links.filter(v=>v.n===lp).map(v=>v.k);
 if(same.length)notes.push('LP '+lp+' shared with '+same.join(' and '));
 const rank=hits.length+Number(!!soulPath)+Number(flipped||mirrorLucky)+Number(!!birthSoul&&!flipped)+Number(allies.length===targets.length)+Number(same.length>0)-clash.length;
 const qualifies=(hits.length>=2&&rank>=2)||(hits.length>=1&&rank>=3);
 const priority=qualifies&&hits.length>=3&&(flipped||mirrorLucky||soulPath||birthSoul);
 return {hits,notes,rank,qualifies,usage,priority:!!priority};
}
