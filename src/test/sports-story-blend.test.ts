import { describe,expect,it } from "vitest";
import { blendStoryPick,storyPushOn } from "@/lib/sports-story-blend";
// The former Story method relies on removed hours, records and cross-layer comparisons.
describe("Retired story blend",()=>{
  it.each(["NFL","NBA","NHL","College Football","College Basketball","UEFA Nations League"])("cannot change %s picks",league=>{
    expect(storyPushOn(league)).toBe(false);
    expect(blendStoryPick(league,{home:0.01,away:0,pick:"home"},{selected:"away",confidence:"High"})).toEqual({pick:"home",storyMoved:false});
  });
});
