const drawings={
 All:'<rect x="4" y="4" width="14" height="14" rx="4"/><rect x="26" y="4" width="14" height="14" rx="4"/><rect x="4" y="26" width="14" height="14" rx="4"/><rect x="26" y="26" width="14" height="14" rx="4"/>',
 NFL:'<g transform="rotate(-37 22 22)"><path d="M1 22C11 5 33 5 43 22C33 39 11 39 1 22Z"/><path d="M9 14q-3 8 0 16M35 14q3 8 0 16M14 22h16M17 19v6m5-6v6m5-6v6"/></g>',
 NBA:'<g transform="rotate(-26 22 22)"><circle cx="22" cy="22" r="18"/><path d="M4 22h36M22 4v36M10 9Q25 22 10 35M34 9Q19 22 34 35"/></g>',
 NHL:'<path d="M3 6l14 27q2 4 7 4h12q4 0 4-4v-2h-20L8 4M36 6 26 25m-13 5H4v7h8M33 31v6"/><ellipse cx="31" cy="22" rx="7" ry="2.4"/><path d="M24 22v4c0 3 14 3 14 0v-4"/>',
 MLB:'<circle cx="22" cy="22" r="18"/><path d="M10 9Q25 22 10 35M34 9Q19 22 34 35M12 17l5-2m-3 7h6m-8 5 5 2m15-12-5-2m3 7h-6m8 5-5 2"/>',
 Soccer:'<circle cx="22" cy="22" r="18"/><path d="m22 14 8 6-3 9H17l-3-9 8-6Zm0 0V8l-7-2m7 2 7-2M14 20l-6-1-3 6m3-6v-7m22 8 6-1 3 6m-3-6v-7m-9 17 4 5-4 5m4-5 5-2m-19-3-4 5 4 5m-4-5-5-2"/>',
 UFC:'<path d="M11 29 6 20v-8q0-5 6-3V7q0-5 7-2 4-5 8 1 7-3 8 4v8l3 2-5 10v9H11Zm0 1h22M12 9v8m7-12v10m8-9v9m8 3-10-1c-6 0-6 6-1 6h4l-3 4M15 35h5"/>',
 calendar:'<rect x="5" y="9" width="34" height="31" rx="6"/><path d="M5 18h34M14 4v9M30 4v9M13 25h4m6 0h4m-14 7h4m6 0h4"/>',
 bolt:'<path fill="currentColor" stroke="none" d="M22 1 6 26h13l-3 17L39 15H25l6-14Z"/>',
 search:'<circle cx="18" cy="18" r="13"/><path d="m28 28 11 11"/>'
};
export const icon=k=>`<svg class="icon" viewBox="0 0 44 44" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${drawings[k]||''}</svg>`;
export const esc=v=>String(v??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
export const fmt=(s,style={month:'short',day:'numeric',year:'numeric'})=>new Date(s+'T12:00Z').toLocaleDateString('en-US',{...style,timeZone:'UTC'});
export const clock=t=>t?((+t.slice(0,2)%12||12)+t.slice(2)+' '+(parseInt(t)<12?'AM':'PM')):'TBD';
const palette={orange:'#fb963c',silver:'#cdd5df',gold:'#ffc65b',navy:'#6688eb',blue:'#6a9ffc',red:'#ff6e5e',yellow:'#f5cb43',green:'#50c398',purple:'#b99af8',maroon:'#e38496',black:'#9296a4',white:'#f5eee2',teal:'#64c4c3'};
export function badge(t,name,alt){
 const letters=(t?.key||name.split(/[\s-]+/).map(s=>s[0]).join('').slice(0,3)).toUpperCase();
 const color=palette[t?.colors?.[0]?.toLowerCase()]||(alt?'#e7ad72':'#98b6f2');
 return `<span class="badge" style="--team:${color}" aria-hidden="true">${esc(letters.length<2?name.slice(0,3).toUpperCase():letters)}</span>`;
}

const hockey=Object.fromEntries('Anaheim Boston Buffalo Calgary Carolina Chicago Colorado Columbus Dallas Detroit Edmonton Florida LosAngeles Minnesota Montreal Nashville NewJersey NewYorkIslanders NewYorkRangers Ottawa Philadelphia Pittsburgh SanJose Seattle StLouis TampaBay Toronto Utah Vancouver Vegas Washington Winnipeg'.split(' ').map((n,i)=>[n.toLowerCase(),'ANA BOS BUF CGY CAR CHI COL CBJ DAL DET EDM FLA LAK MIN MTL NSH NJD NYI NYR OTT PHI PIT SJS SEA STL TBL TOR UTA VAN VGK WSH WPG'.split(' ')[i]]));
const soccer={chelsea:363,astonvilla:362,realbetis:244,athleticclub:93,fcporto:437,slbenfica:1929,arsenal:359,manchestercity:382,liverpool:364,manchesterunited:360,barcelona:83,realmadrid:86};
const imageMark=(src,placeholder,cls)=>`<span class="mark ${cls}" aria-hidden="true">${placeholder}${src?`<img alt="" decoding="async" loading="lazy" referrerpolicy="no-referrer" src="${esc(src)}">`:''}</span>`;
export function leagueMark(s){
 const src=['NFL','NBA','NHL','MLB','UFC'].includes(s)?'https://a.espncdn.com/i/teamlogos/leagues/500/'+s.toLowerCase()+'.png':'';
 return imageMark(src,icon(s),'sportmark');
}
export function teamMark(t,name,league,remote,alt){
 let src='';
 const k=name.toLowerCase().replace(/[^a-z]/g,'');
 if(/^https:\/\/a\.espncdn\.com\/i\/teamlogos\//.test(remote||''))src=remote;
 else if(league==='NHL'){
  const code=Object.entries(hockey).find(([prefix])=>k.startsWith(prefix))?.[1];
  if(code)src='https://assets.nhle.com/logos/nhl/svg/'+code+'_dark.svg';
 }else if(league==='Soccer'&&soccer[k])src='https://a.espncdn.com/i/teamlogos/soccer/500/'+soccer[k]+'.png';
 else if(t?.key&&['NFL','MLB','NBA'].includes(league)){
  const id=({JAC:'jax',GSW:'gs',NOP:'no',NYK:'ny',SAS:'sa',UTA:'utah',WSH:'wsh'})[t.key]||t.key.toLowerCase();
  src='https://a.espncdn.com/i/teamlogos/'+league.toLowerCase()+'/500/'+id+'.png';
 }
 return imageMark(src,badge(t,name,alt),'clubmark');
}
