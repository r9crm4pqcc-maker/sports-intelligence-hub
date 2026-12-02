import { describe, it, expect } from "vitest";
import { cueDayPercent } from "@/lib/path28";
import { replaceCorrection, acceptImprovedFit, tuneLeagueWeights, recordFinalWinners, finalGameWinner, reviewWinnerCorrection, type WinnerCorrection, type ResultObservation } from "@/lib/sports-feedback";
import { runVotes } from "@/lib/vote-decode";
import nfl from "@/lib/nfl-season-2026.json";
import { marketOutcome, evaluateMarketForecasts, fitMarket, DEFAULT_MARKET_WEIGHTS } from "@/lib/market-learning";
import { calcMarketCode, TRADING_ENTITIES } from "@/lib/trading-ai";
describe("CUE and feedback", () => {
  it("uses the original CUE November 26 score of 67, not the averaged 73", () => { expect(cueDayPercent(2026,11,26)).toBe(67); });
  it("replaces the label for the same game instead of counting twice", () => { const row: WinnerCorrection = { id:"NFL:1", league:"NFL", winner:"away", input:{year:2026,month:11,day:26,away:{name:"A",people:[]},home:{name:"H",people:[]}}, settled:true, correctedAt:"2026-11-26" }; expect(replaceCorrection([row], {...row,winner:"home"})).toEqual([{...row,winner:"home"}]); });
  it("promotes only more wins with no lost replay wins", () => { expect(acceptImprovedFit([true,false],[true,true])).toBe(true); expect(acceptImprovedFit([true,false,false],[false,true,true])).toBe(false); expect(acceptImprovedFit([true,false],[true,false])).toBe(false); });
  it("saved winner corrections cannot tune or flip an order-only pick", () => {
    const game = (nfl as unknown as { games: { id: string; input: WinnerCorrection["input"] }[] }).games[0];
    if (!game) throw new Error("NFL sample missing");
    const initial = runVotes(game.input);
    const desired = initial.pick === "home" ? "away" as const : "home" as const;
    const correction: WinnerCorrection = { id: `NFL:${game.id}`, league: "NFL", winner: desired, input: game.input, settled: true, correctedAt: "2026-12-01" };
    const tuned = tuneLeagueWeights({ league:"NFL", incumbent:{test:999}, globalWeights:{test:999}, allLeagues:{}, samples:[correction], overrides:[correction], targetId:correction.id });
    expect(tuned.weights).toEqual({}); expect(tuned.targetFlipped).toBe(false);
    expect(runVotes({...game.input,weightProfileOverride:{global:tuned.weights}})).toEqual(initial);
  });
  it("uses observed open-to-close movement, not the model as the outcome", () => { expect(marketOutcome({ date:"2026-11-25", open:703.20, close:716.70 })).toBe("UP"); expect(marketOutcome({ date:"2026-11-24",open:720,close:718.78 })).toBe("DOWN"); });
  it("excludes forecasts recorded after the opening benchmark", () => { const bars=[{date:"2026-11-25",open:703.20,close:716.70}]; expect(evaluateMarketForecasts([{date:"2026-11-25",call:"UP",observedAt:"2026-11-25T18:00:00Z"}],bars).total).toBe(0); expect(evaluateMarketForecasts([{date:"2026-11-25",call:"UP",observedAt:"2026-11-25T10:00:00Z"}],bars)).toEqual({hits:1,total:1}); });
  it("market fitting cannot drop below incumbent replay hits", () => { const entity=TRADING_ENTITIES.find(e=>e.symbol==="SPY"); if(!entity) throw new Error("SPY missing"); const bars=[{date:"2026-11-25",open:703.20,close:716.70},{date:"2026-11-24",open:720,close:718.78}]; const fit=fitMarket(entity,bars,DEFAULT_MARKET_WEIGHTS); expect(fit.hits).toBeGreaterThanOrEqual(fit.before); expect(calcMarketCode(entity,11,26,2026,fit.weights).cuePercent).toBe(67); });
});

describe("Automatic corrected winners", () => {
  const input: WinnerCorrection["input"] = { year:2026, month:11, day:29, league:"NFL", home:{name:"Home",people:[]},away:{name:"Away",people:[]} };
  const observation: ResultObservation = { input, game: { id:"29",league:"NFL",status:"post",statusDetail:"Final",startTime:"2026-11-29T18:00:00Z",homeTeam:"Home",awayTeam:"Away",homeScore:"10",awayScore:"20",homeAbbr:"H",awayAbbr:"A",homeRecord:"",awayRecord:"",odds:{} } };
  it("automatically records a November 29 final without requiring a frozen pregame forecast", () => {
    const rows = recordFinalWinners([], [observation], "2026-12-01T03:45:00Z");
    expect(rows[0]?.winner).toBe("away"); expect(rows[0]?.settled).toBe(true); expect(rows[0]?.source).toBe("scoreboard"); expect(rows[0]?.forecast).toBeUndefined();
  });
  it("does not treat a live game as a confirmed result", () => expect(finalGameWinner({...observation.game,status:"in"})).toBeNull());
  it("does not fabricate a two-way winner for a draw", () => expect(finalGameWinner({...observation.game,homeScore:"20"})).toBeNull());
  it.each(["", "NaN", "-1"])("rejects invalid final score %s", homeScore => expect(finalGameWinner({...observation.game,homeScore})).toBeNull());
  it("keeps every result when a slate arrives together and does not duplicate it on refresh", () => {
    const observations = [observation,{...observation,game:{...observation.game,id:"30"}}];
    const rows = recordFinalWinners([], observations, "2026-12-01");
    expect(rows.map(r=>r.id)).toEqual(["NFL:29","NFL:30"]);
    expect(recordFinalWinners(rows,observations,"2026-12-02")).toBe(rows);
  });
  it("retains a user's settled correction instead of replacing it with the feed", () => {
    const row: WinnerCorrection = {id:"NFL:29",league:"NFL",input,winner:"home",settled:true,correctedAt:"2026-12-01",source:"manual"};
    expect(recordFinalWinners([row],[observation],"2026-12-02")[0]).toEqual(row);
  });
  it("preserves the original forecast when appending a final result", () => {
    const forecast = {pick:"home" as const,capturedAt:"2026-11-29T12:00:00Z"};
    const rows = recordFinalWinners([], [{...observation,forecast}], "2026-12-01");
    const row = rows[0]; if(!row) throw new Error("Result missing");
    expect(row.forecast).toEqual(forecast); expect(reviewWinnerCorrection(row).forward?.hit).toBe(false);
  });
  it("refreshes retrospective review inputs as verified people finish loading", () => {
    const rows = recordFinalWinners([], [observation], "2026-12-01");
    const complete: WinnerCorrection["input"] = {...input,home:{...input.home,people:[{name:"Joe Burrow",role:"quarterback",dob:"1996-12-10"}]}};
    const updated = recordFinalWinners(rows,[{...observation,input:complete}],"2026-12-01");
    expect(updated[0]?.input.home.people[0]?.name).toBe("Joe Burrow");
    expect(updated).toHaveLength(1);
  });
  it("never refreshes a frozen forecast's inputs from later people data", () => {
    const forecast = {pick:"home" as const,capturedAt:"2026-11-29T12:00:00Z"};
    const rows = recordFinalWinners([], [{...observation,forecast}], "2026-12-01");
    const changed: WinnerCorrection["input"] = {...input,home:{...input.home,people:[{name:"Late person",role:"player",dob:"2000-01-01"}]}};
    const updated = recordFinalWinners(rows,[{...observation,input:changed}],"2026-12-02");
    expect(updated[0]?.input.home.people).toEqual([]);
  });
  it("reviews the first deciding tier without changing future order-only picks", () => {
    const original = runVotes(input);
    const rows = recordFinalWinners([], [observation], "2026-12-01");
    const row = rows[0]; if(!row) throw new Error("Result missing");
    expect(reviewWinnerCorrection(row).priority).toBe(null); expect(reviewWinnerCorrection(row).status).toBe("miss");
    expect(runVotes(input)).toEqual(original);
  });
});