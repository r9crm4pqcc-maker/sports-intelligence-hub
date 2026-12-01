import { describe, expect, it } from "vitest";
import { runVotes, type VoteInput } from "@/lib/vote-decode";
import { enforceSportsLayerOrder, resolveSportsOrder, SPORTS_SPECIAL_DATES_ENABLED } from "@/lib/sports-layer-policy";
import { sportsCycles } from "@/lib/sports-cycles";
import { readEntity, gameEnergies, sideScore } from "@/lib/full-decode";
import { blendStoryPick } from "@/lib/sports-story-blend";

const input: VoteInput = { year:2026, month:11, day:30, league:"NFL", home:{name:"Home",founded:[1960,1,1],colors:["Orange"],people:[{name:"Patrick Mahomes",role:"quarterback",dob:"1995-09-17",jersey:"15"}]}, away:{name:"Away",founded:[1966,1,1],colors:["Silver"],people:[]}, city:"City",cityFounded:[1901,1,1] };
const signature = (i: VoteInput) => { const r=runVotes(i); return {home:r.home,away:r.away,pick:r.pick,votes:r.votes}; };
describe("Kept sports factors", () => {
  const removed: [string, Partial<VoteInput>][] = [
    ["current/all-time records",{home:{...input.home,record:"99-0"},away:{...input.away,record:"0-99"}}],
    ["home and away splits",{home:{...input.home,splitHome:"99-0",splitRoad:"0-99",split:"99-0"}}],
    ["H2H/series records",{home:{...input.home,h2hWins:99,seriesWins:99},away:{...input.away,h2hWins:0}}],
    ["streaks and record vibrations",{home:{...input.home,streak:"W9",record:"9-9"}}],
    ["form/rest/injury performance model",{home:{...input.home,form:"99-0",rest:0,outs:99}}],
    ["personal and closing hours",{hour:23}],
    ["lunar phase, illumination and transits",{gameStartTime:"2026-11-30T23:00:00Z",venueTimeZone:"America/New_York"}],
    ["prior milestone records",{priorNumbers:[9,99,999],sharedSeries:[9,99]}],
    ["legacy numerology override",{numerologyFirst:false,spiritualSweep:true,candidateMethod:true}],
  ];
  it.each(removed)("ignores %s in all sport modes", (_label,patch) => {
    for (const codeMode of ["learned","backup"] as const) expect(signature({...input,...patch,codeMode})).toEqual(signature({...input,codeMode}));
  });
  it("keeps Universal Day 6, secondary 30/3, Universal Month 12/3 and Universal Year 10/1 for November 30, 2026",()=>{
    const r=runVotes(input); expect(r.universalDay).toEqual({compound:24,reduced:6});
    expect(r.dayOfMonth).toEqual({compound:30,reduced:3}); expect(r.universalMonth).toEqual({compound:12,reduced:3}); expect(r.universalYear).toEqual({compound:10,reduced:1});
  });
  it("uses only retained rule IDs including the subsequently confirmed team Life Path-to-day reading",()=>{
    const allowed=["team-lifepath-universal-day","universal-day-six","secondary-day","personal-year","personal-month","opponent-trine","opponent-clash","enemy-year","year-trine","month-trine","month-clash","lucky","jersey","city-lifepath","first-letter","first-vowel","color-support","lifepath-team","lifepath-opponent","fatal-date","challenging-date","soulmate-date","beneficial-date"];
    const r=runVotes(input); expect(r.votes.length).toBeGreaterThan(0);
    for(const v of r.votes) expect(allowed).toContain(v.signalId?.split("/kept-")[1]);
  });
  it("keeps special dates free and unlocked",()=>expect(SPORTS_SPECIAL_DATES_ENABLED).toBe(true));
  it("reads the user's 33-to-5 friendship in the leading Universal Day layer on November 29",()=>{
    const r=runVotes({...input,day:29,home:{...input.home,name:"Cincinnati Bengals",founded:[1967,5,23]},away:{name:"Opponent",people:[]}});
    expect(r.universalDay.reduced).toBe(5);
    expect(r.reads.home.lp).toEqual({compound:33,reduced:33});
    const signal=r.votes.find(v=>v.signalId==="Number pairs/kept-team-lifepath-universal-day");
    expect(signal?.side).toBe("home"); expect(signal?.priority).toBe(0);
    expect(signal?.reason).toContain("33 vs 32/5 — friend");
  });
  it("scores an exact birthday as a beneficial date without any access gate",()=>{
    const r=runVotes({...input,year:2026,month:9,day:17});
    const v=r.votes.find(v=>v.signalId==="Number pairs/kept-beneficial-date" && v.reason.startsWith("Patrick Mahomes"));
    expect(v?.side).toBe("home"); expect(v?.weight).toBe(1); expect(v?.baseWeight).toBeUndefined();
  });
  it("Mahomes is Pig and has enemy-year opposition in the 2025 Snake year",()=>{
    const r=runVotes({...input,year:2025,month:2,day:9});
    expect(r.entities.find(e=>e.name==="Patrick Mahomes")?.yearSign).toBe("Pig");
    const v=r.votes.find(v=>v.signalId==="Chinese zodiac/kept-enemy-year" && v.reason.startsWith("Patrick Mahomes"));
    expect(v?.side).toBe("away"); expect(v?.priority).toBe(4); expect(v?.weight).toBe(1);
  });
  it("removed full-decode cycles and sky cannot become a second pick scorer",()=>{
    const r=readEntity([1995,9,17],[2026,11,30],23); expect(r.pd.reduced).toBe(0);expect(r.pw.reduced).toBe(0);expect(r.ph).toEqual([0,0,0]);expect(r.doy).toBe(0);expect(r.woy).toBe(0);expect(r.matrix.lovers).toEqual([]);expect(sideScore(r,6)).toBe(0);
    expect(gameEnergies([2026,11,30],23).transits).toEqual([]);
  });
  it("retired Story Reading cannot flip any sport's pick",()=>{
    for(const lg of ["NFL","NBA","NHL","College Basketball","UEFA Nations League"]) expect(blendStoryPick(lg,{home:1,away:0,pick:"home"},{selected:"away",confidence:"High"})).toEqual({pick:"home",storyMoved:false});
  });
});
describe("Order-only sports system",()=>{
  it.each([0,1,2,3])("number priority %s precedes Chinese, city and seasoning", priority=>{
    expect(resolveSportsOrder([{side:"home",weight:0,priority}, ...[4,5,6,7,8].map(priority=>({side:"away" as const,weight:1e9,priority}))])).toEqual({side:"home",priority,conflict:false});
  });
  it("enemy year precedes all other Chinese signs without a multiplier",()=>{
    expect(resolveSportsOrder([{side:"away",weight:0,priority:4},{side:"home",weight:999,priority:5},{side:"home",weight:999,priority:6}])).toEqual({side:"away",priority:4,conflict:false});
  });
  it("city precedes seasoning",()=>expect(resolveSportsOrder([{side:"home",weight:0,priority:7},{side:"away",weight:999,priority:8}]).side).toBe("home"));
  it("seasoning alone never creates a pick",()=>expect(resolveSportsOrder([{side:"home",weight:999,priority:8}])).toEqual({side:null,priority:null,conflict:false}));
  it("duplicates cannot outweigh conflicting primary readings",()=>{
    const votes=[{side:"away" as const,weight:1,priority:1}, ...Array.from({length:100},()=>({side:"home" as const,weight:999,priority:1}))];
    expect(resolveSportsOrder(votes)).toEqual({side:null,priority:1,conflict:true});
  });
  it("ignores global, league, raw and saved personal weights",()=>{
    const base=signature(input);
    const profile={global:{"Game-day energy/kept-universal-day-six":0},leagues:{NFL:{"Number pairs/kept-secondary-day":1e9}}};
    expect(signature({...input,weightProfileOverride:profile})).toEqual(base);
    expect(signature({...input,weightMode:"raw"})).toEqual(base);
    expect(signature({...input,codeMode:"backup"})).toEqual(base);
  });
  it("legacy order adapter creates only a single binary marker",()=>{
    const votes=[{side:"home" as const,weight:100,priority:0},{side:"away" as const,weight:1e9,priority:4}];
    enforceSportsLayerOrder(votes);expect(votes.map(v=>v.weight)).toEqual([1,0]);
  });
});
describe("Sports birthday boundaries",()=>{
  it("Personal Year changes on September 17, not January 1",()=>{
    expect(sportsCycles(9,17,2026,1,1).py.root).toBe(8);expect(sportsCycles(9,17,2026,9,16).py.root).toBe(8);expect(sportsCycles(9,17,2026,9,17).py.root).toBe(9);
  });
  it("Personal Month changes on the birth day",()=>{
    expect(sportsCycles(9,17,2026,11,16).pm).toEqual({compound:19,reduced:1});expect(sportsCycles(9,17,2026,11,17).pm).toEqual({compound:20,reduced:11});
  });
});
