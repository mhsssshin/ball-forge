/** runs the offline defence in short slices so a slow phone never freezes */
import type { Ghost } from '../game/sim/ghost';
import { offlineSim } from '../game/sim/meta';
import type { OfflineReport, SaveData } from '../game/sim/types';

/** longest the main thread is held before handing it back (one battle may run over) */
export const SLICE_MS = 12;
/** total computing time after which the report is closed with the battles played so far */
export const BUDGET_MS = 5000;

export async function runOffline(
  s: SaveData,
  now: number,
  pool: readonly Ghost[],
  clock: () => number = () => performance.now(),
  pause: () => Promise<void> = () => new Promise((ok) => setTimeout(ok, 0)),
): Promise<OfflineReport | null> {
  const sim = offlineSim(s, now, pool);
  let spent = 0;
  let from = clock();
  let step = sim.next();
  while (!step.done) {
    const slice = clock() - from;
    const stop = spent + slice >= BUDGET_MS;
    if (!stop && slice >= SLICE_MS) {
      spent += slice;
      await pause();
      from = clock();
    }
    step = sim.next(stop);
  }
  return step.value;
}
