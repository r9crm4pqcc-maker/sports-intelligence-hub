import { runMonteCarlo, type MonteCarloResult, type MonteCarloStats } from "./monte-carlo";
import type { VoteResult } from "./vote-decode";

export interface MonteCarloWorkerRequest {
  id: string;
  vote: Pick<VoteResult, "votes" | "home" | "away">;
  stats?: MonteCarloStats;
  iterations?: number;
  seed?: number;
}

export interface MonteCarloWorkerResponse {
  id: string;
  result: MonteCarloResult;
}

self.onmessage = (event: MessageEvent<MonteCarloWorkerRequest>) => {
  const { id, vote, stats, iterations, seed } = event.data;
  const result = runMonteCarlo(vote, { iterations, seed, stats });
  self.postMessage({ id, result } satisfies MonteCarloWorkerResponse);
};