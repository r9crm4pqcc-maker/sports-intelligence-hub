import type { MonteCarloResult, MonteCarloStats } from "./monte-carlo";
import type { VoteResult } from "./vote-decode";

// One worker and serialized jobs keep a full slate from saturating the device.
const results = new Map<string, Promise<MonteCarloResult>>();
let queue: Promise<unknown> = Promise.resolve();
export function simulateMatchup(vote: Pick<VoteResult, "votes" | "home" | "away">, stats: MonteCarloStats): Promise<MonteCarloResult> {
  const key = JSON.stringify({ model: 2, vote, stats });
  const existing = results.get(key);
  if (existing) return existing;
  const job = queue.catch(() => undefined).then(() => new Promise<MonteCarloResult>((resolve, reject) => {
    if (typeof Worker === "undefined") { reject(new Error("Automatic simulation requires browser worker support.")); return; }
    let worker: Worker;
    try { worker = new Worker(new URL("./monte-carlo.worker.ts", import.meta.url), { type: "module" }); }
    catch (error) { reject(error); return; }
    const timeout = setTimeout(() => { worker.terminate(); reject(new Error("Simulation did not finish.")); }, 120000);
    worker.onmessage = (event: MessageEvent<{ result: MonteCarloResult }>) => { clearTimeout(timeout); worker.terminate(); resolve(event.data.result); };
    worker.onerror = () => { clearTimeout(timeout); worker.terminate(); reject(new Error("Simulation is unavailable.")); };
    worker.postMessage({ id: key, vote, stats, iterations: 1_000_000 });
  }));
  results.set(key, job);
  void job.catch(() => results.delete(key));
  queue = job;
  if (results.size > 200) { const oldest = results.keys().next().value; if (oldest) results.delete(oldest); }
  return job;
}