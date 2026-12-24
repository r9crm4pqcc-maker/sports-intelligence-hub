// Prior-week results only. All differences are away minus home.
export function rankTeams(history){
 const teams=new Map();
 for(const g of history)for(const key of [g.a,g.b]){
  if(!teams.has(key))teams.set(key,[]);
  teams.get(key).push({score:(g.a===key?1:-1)*(g.x-g.y),vs:g.a===key?g.b:g.a,home:g.b===key,date:g.date});
 }
 const result=new Map();
 const mean=(rows,fn)=>rows.length?rows.reduce((a,x)=>a+fn(x),0)/rows.length:0;
 for(const [t,rows] of teams){
  const streak=rows.slice(-5);
  const record=x=>Math.sign(x.score),diff=x=>Math.max(-1,Math.min(1,x.score/21));
  const opponent=x=>mean(teams.get(x.vs),record);
  const won=rows.filter(x=>x.score>0);
  result.set(t,{margin:mean(rows,diff),record:mean(rows,record),sos:mean(rows,opponent),sov:mean(won,opponent),recent:mean(streak,diff),home:mean(rows.filter(x=>x.home),record),away:mean(rows.filter(x=>!x.home),record),last:rows.at(-1).date});
 }
 return result;
}
export function values(ranks,prev,a,b,w){
 const x=ranks.get(a),y=ranks.get(b);
 const d=k=>(x?.[k]||0)-(y?.[k]||0);
 const p=(prev.get(a)?.margin||0)-(prev.get(b)?.margin||0);
 const early=Math.exp(-(w-1)/3);
 const rest=x&&y?Math.max(-1,Math.min(1,(Date.parse(y.last)-Date.parse(x.last))/345600000)):0;
 return ['margin','record','sos','recent','sov'].map(k=>(1-early)*d(k)).concat([early*p,rest,-1]);
}
export const factors=['Point differential','Record','Schedule strength','Last five','Opponents beaten','Previous season margin','Rest','Home field'];
export const strength=(xs,weights)=>xs.reduce((s,x,i)=>s+x*weights[i],0);
