import { describe, expect, it } from "vitest";
import { runVotes, type VoteInput } from "@/lib/vote-decode";
import { enforceSportsLayerOrder, resolveSportsOrder, SPORTS_SPECIAL_DATES_ENABLED } from "@/lib/sports-layer-policy";
import { sportsCycles } from "@/lib/sports-cycles";
import { readEntity, gameEnergies, sideScore } from "@/lib/full-decode";
import { runCascade, closingHour } from "@/lib/sports-cascade";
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
    const r=runVotes(input); expect(r.universalDay).toEqual({compound:15,reduced:6});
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
    expect(signal?.reason).toContain("33 vs 23/5 — friend");
  });
  it("Mahomes is Pig, and a Pig franchise in the 2025 Snake year loses the Chinese tier to its opponent",()=>{
    const r=runVotes({...input,year:2025,month:2,day:9});
    expect(r.entities.find(e=>e.name==="Patrick Mahomes")?.yearSign).toBe("Pig");
    const step=runCascade(r,{homeName:"Home",awayName:"Away"}).steps.find(s=>s.tier==="chinese");
    expect(step?.side).toBe("away"); expect(step?.detail).toContain("enemy year");
  });
  it("removed full-decode cycles and sky cannot become a second pick scorer",()=>{
    const r=readEntity([1995,9,17],[2026,11,30],23); expect(r.doy).toBe(0);expect(r.woy).toBe(0);expect(r.matrix.lovers).toEqual([]);expect(sideScore(r,6)).toBe(0);
    expect(gameEnergies([2026,11,30],23).transits).toEqual([]);
  });
  it("retired Story Reading cannot flip any sport's pick",()=>{
    for(const lg of ["NFL","NBA","NHL","College Basketball","UEFA Nations League"]) expect(blendStoryPick(lg,{home:1,away:0,pick:"home"},{selected:"away",confidence:"High"})).toEqual({pick:"home",storyMoved:false});
  });
});
describe("Hierarchy-weighted sports system (no passes)",()=>{
  it.each([0,1,2,3])("number priority %s carries higher default weight than seasoning", priority=>{
    const r = resolveSportsOrder([{side:"home",weight:0,priority},{side:"away",weight:0,priority:8}]);
    expect(r.side).toBe("home"); expect(r.conflict).toBe(false);
  });
  it("enemy year outweighs a single other Chinese sign",()=>{
    const r = resolveSportsOrder([{side:"away",weight:0,priority:4},{side:"home",weight:0,priority:5},{side:"home",weight:0,priority:6}]);
    expect(r.side).toBe("away"); expect(r.conflict).toBe(false);
  });
  it("city outweighs seasoning",()=>expect(resolveSportsOrder([{side:"home",weight:0,priority:7},{side:"away",weight:0,priority:8}]).side).toBe("home"));
  it("the cascade names a side even when a legacy layer is split",()=>{
    const votes=[{side:"away" as const,weight:4,priority:1},{side:"home" as const,weight:8,priority:1}];
    expect(resolveSportsOrder(votes).conflict).toBe(true);
    expect(["home","away"]).toContain(runCascade(runVotes(input),{homeName:"Home",awayName:"Away"}).pick);
  });
  it("ignores global, league, raw and saved personal weights",()=>{
    const base=signature(input);
    const profile={global:{"Game-day energy/kept-universal-day-six":0},leagues:{NFL:{"Number pairs/kept-secondary-day":1e9}}};
    expect(signature({...input,weightProfileOverride:profile})).toEqual(base);
    expect(signature({...input,weightMode:"raw"})).toEqual(base);
    expect(signature({...input,codeMode:"backup"})).toEqual(base);
  });
  it("legacy order adapter only marks the deciding signal, never a weight",()=>{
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
describe("Closing hour tier",()=>{
  it("closes three hours after kickoff on the venue clock",()=>{
    expect(closingHour(17)).toBe(8); expect(closingHour(20)).toBe(11); expect(closingHour(13)).toBe(4); expect(closingHour(null)).toBe(null);
  });
  it("only reads the finishing hours 1, 8, 9 and 11",()=>{
    const r=runVotes(input);
    const at=(hour:number|null)=>runCascade(r,{homeName:"Home",awayName:"Away",kickoffHour:hour}).steps.find(s=>s.tier==="closing");
    expect(at(13)?.side).toBe(null); expect(at(null)?.side).toBe(null);
    expect(at(18)?.side).toBe("home"); // closes in the 9 hour; Home is Life Path 9
  });
  it("sits below founding and above seasoning, and never reverses a higher tier",()=>{
    const r=runVotes(input);
    const base=runCascade(r,{homeName:"Home",awayName:"Away"});
    for(const hour of [10,17,18,20]){
      const c=runCascade(r,{homeName:"Home",awayName:"Away",kickoffHour:hour});
      expect(c.pick).toBe(base.pick); expect(c.decider).toBe(base.decider);
      const order=c.steps.map(s=>s.tier);
      expect(order.indexOf("closing")).toBeGreaterThan(order.indexOf("founding")); expect(order.indexOf("closing")).toBeLessThan(order.indexOf("seasoning"));
    }
  });
});
