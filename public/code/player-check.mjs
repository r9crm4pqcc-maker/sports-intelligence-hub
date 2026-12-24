import {signals}from './props.mjs';
import {esc as e}from './graphics.mjs';
const roles=[
 ['NFL / CFB · RB1 or RB2','Rushing yards'],['NFL / CFB · WR1–3 or TE1','Receiving yards'],
 ['NBA / WNBA / CBB · Starter or high-usage sixth or seventh player','Points'],
 ['MLB · Hitter in slots 1–6','Hit'],['MLB · Starting pitcher','Strikeouts'],
 ['NHL · Top six, first defense pair or PP1','Shots on goal'],
 ['Soccer · Attacker, penalty or set-piece taker','Shot on target'],
 ['UFC / Boxing · Main card','Strikes landed'],['Tennis · Seeded player','Aces'],['Golf · Seeded player','Birdies']
];
export function checkForm(date){
 return `<details class="manual panel"><summary>Check another player</summary>
 <form id="playerCheck">
 <label>Player<input name="person" required maxlength="80"></label>
 <label>Birthdate<input type="date" name="birth" required max="${date}"></label>
 <label>Jersey, if worn<input name="jersey" type="number" min="0" max="999"></label>
 <label>Own team Life Path, if known<select name="lp"><option value="">None</option>${[1,2,3,4,5,6,7,8,9,11,22,28,33].map(n=>'<option>'+n+'</option>').join('')}</select></label>
 <label class="wide">Role<select name="role">${roles.map(([role],i)=>`<option value="${i}">${e(role)}</option>`).join('')}</select></label>
 <label class="wide"><input name="eligible" type="checkbox" required> I verified the player is active in this role for the selected date.</label>
 <button type="submit">Check matches</button><output class="wide" aria-live="polite"></output>
 </form></details>`;
}
export function checkOne(ev,date){
 ev.preventDefault();
 const form=ev.target,fields=new FormData(form),k=Number(fields.get('role'));
 const single=k>=7;
 const s=signals(date,{dob:fields.get('birth'),jersey:single?null:fields.get('jersey')},single?0:Number(fields.get('lp')));
 form.querySelector('output').textContent=s?fields.get('person')+' · '+(s.layers>=2?roles[k][1]:'Pass')+' · '+s.layers+'/3 matches · Life Path '+s.path+' · Personal day '+s.personal+(s.hits.length?' · '+s.hits.join(' · '):'')+(single?' · Individual events lack the jersey and team checks. The two-match rule prevents a ranked prop.':''):'Check the birthdate.';
}
