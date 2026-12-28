/** old saves coming back after 8 hours: the boot path and the offline report */
import { describe, expect, it } from 'vitest';
import { SEED_GHOSTS } from '../../src/game/sim/ghost';
import { claimOffline, computeOffline, sanitizeSave } from '../../src/game/sim/meta';
import { BUDGET_MS, runOffline } from '../../src/platform/offline';

const NOW = 1_800_000_000_000;
const common = { onboarded: true, firstBox: true, wins: 12, losses: 5, unlocked: 6, stage: 6, seed: 12345, lastSeen: NOW - 8 * 3_600_000, owned: ['glass', 'laser', 'shards', 'turret', 'meteors'] };
const OLD = {
  'v0.1': { ...common, v: 1, base: 'glass', weapon: 'turret', gimmick: 'shards' },
  'v0.2': { ...common, v: 2, base: 'glass', weapon1: 'laser', weapon2: 'turret', aura: 'shield', wall: 'meteors' },
};

describe.each(Object.entries(OLD))('%s save after 8 h', (_, raw) => {
  const load = () => sanitizeSave(JSON.parse(JSON.stringify(raw)), NOW);

  it('gives a full report in slices, the same as in one go', async () => {
    let t = 0, pauses = 0;
    const sliced = await runOffline(load(), NOW, SEED_GHOSTS, () => (t += 5), async () => { pauses++; });
    expect(sliced).toEqual(computeOffline(load(), NOW));
    expect(sliced!.wins + sliced!.losses).toBe(48);
    expect(pauses).toBeGreaterThan(5);
  });

  it('closes the report early when computing takes too long, and it can be claimed', async () => {
    const save = load();
    let t = 0;
    const report = (await runOffline(save, NOW, SEED_GHOSTS, () => (t += BUDGET_MS / 4), async () => {}))!;
    expect(report.wins + report.losses).toBeGreaterThan(0);
    expect(report.wins + report.losses).toBeLessThan(48);
    claimOffline(save, report, NOW);
    expect(save.pvp.wins + save.pvp.losses).toBe(report.wins + report.losses);
    expect(save.pending).toBeNull();
  });
});
