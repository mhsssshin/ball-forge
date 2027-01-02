// best of five and loadout presets: match length, the two-round limit, choosing during the countdown,
// preset editing, save migration and ghost lineups
import { describe, expect, it } from 'vitest';
import { SEED_GHOSTS, ghostLineup, sanitizeBuild, sanitizeGhost } from '../../src/game/sim/ghost';
import { AIM_TICKS, ROUND_END_TICKS, canChoosePreset, choosePreset, runMatch, stepMatch, summarizeRounds } from '../../src/game/sim/match';
import { campaignMatch, defaultSave, equip, ghostMatch, playerLoadout, sanitizeSave } from '../../src/game/sim/meta';
import { hashSim } from '../../src/game/sim/physics';
import { PRESET_MAX, addPreset, cleanPresetName, deletePreset, presetParts, renamePreset, selectPreset, swapLineup } from '../../src/game/sim/presets';
import { rescueMatch } from '../../src/game/sim/rescue';
import type { MatchState, SaveData } from '../../src/game/sim/types';
import { ghostRow } from '../../src/platform/ghosts';

const veteran = (presets = 1): SaveData => {
  const s = { ...defaultSave(0), wins: 5 };
  for (let i = 1; i < presets; i++) addPreset(s);
  selectPreset(s, 0);
  return s;
};
const reload = (s: SaveData): SaveData => sanitizeSave(JSON.parse(JSON.stringify(s)), 0);
const FOE = SEED_GHOSTS[12];

/** plays to the end, calling `pick` once in every countdown */
function play(m: MatchState, pick?: (m: MatchState) => void): MatchState {
  let picked = 0;
  for (let i = 0; i < 40000 && m.phase !== 'matchEnd'; i++) {
    if (pick && m.phase === 'aim' && picked < m.round) { picked = m.round; pick(m); }
    stepMatch(m);
  }
  return m;
}
const used = (m: MatchState): number[] => m.roundLog.map((e) => e.presetIndex);
const threeInARow = (list: number[]): boolean => list.some((x, i) => i >= 2 && list[i - 1] === x && list[i - 2] === x);

describe('best of five', () => {
  it('ends at three wins within five rounds, for champions and ghosts', () => {
    const s = veteran(3);
    for (let seed = 1; seed <= 12; seed++) {
      for (const m of [campaignMatch(s, seed), ghostMatch(s, FOE, seed)]) {
        expect(m.roundsToWin).toBe(3);
        play(m);
        expect(Math.max(...m.wins)).toBe(3);
        expect(m.round).toBeLessThanOrEqual(5);
        expect(m.roundLog).toHaveLength(m.round);
        expect([0, 1].map((t) => m.roundLog.filter((e) => e.winner === t).length)).toEqual(m.wins);
      }
    }
  });

  it('keeps the first fight of a new save at one round', () => {
    expect(campaignMatch(defaultSave(0), 1).roundsToWin).toBe(1);
  });

  it('lets a one-preset save fight all five rounds with it', () => {
    let longest = 0;
    // close fights are the ones that go the distance: try seeds against several ghosts
    for (let k = 0; k < 150 && longest < 5; k++) {
      const m = play(ghostMatch(veteran(), SEED_GHOSTS[k % 15], 1 + k));
      longest = Math.max(longest, m.round);
      expect(used(m).every((i) => i === 0)).toBe(true);
    }
    expect(longest).toBe(5);
  });

  it('never sends two presets out three rounds in a row, and uses three at most twice', () => {
    for (const n of [2, 3]) {
      for (let seed = 1; seed <= 30; seed++) {
        const auto = play(ghostMatch(veteran(n), FOE, seed));
        // a player who keeps asking for the first preset
        const pushy = play(ghostMatch(veteran(n), FOE, seed), (m) => { choosePreset(m, 0); });
        for (const m of [auto, pushy]) {
          expect(threeInARow(used(m))).toBe(false);
          // four rounds fit inside two uses each; only a fifth with two presets needs a third use
          const limit = n === 2 && m.round === 5 ? 3 : 2;
          for (let i = 0; i < n; i++) expect(used(m).filter((x) => x === i).length).toBeLessThanOrEqual(limit);
        }
      }
    }
  });

  it('refuses a spent preset and a pick outside the countdown', () => {
    const m = ghostMatch(veteran(3), FOE, 3);
    m.roundLog.push({ round: 1, presetIndex: 1, foeIndex: 0, winner: 0 }, { round: 2, presetIndex: 1, foeIndex: 1, winner: 1 });
    expect([0, 1, 2].map((i) => canChoosePreset(m, i))).toEqual([true, false, true]);
    expect(choosePreset(m, 1)).toBe(false);
    expect(choosePreset(m, 7)).toBe(false);
    stepMatch(m);
    m.phase = 'clash';
    expect(choosePreset(m, 2)).toBe(false);
  });

  it('applies a pick at once, keeps the countdown, and otherwise follows the lineup order', () => {
    const s = veteran(3);
    selectPreset(s, 2);
    equip(s, 'turret', 'weapon1');
    swapLineup(s, 0, 2);
    const m = ghostMatch(s, FOE, 5);
    expect(m.presetIndex).toBe(2);
    expect(m.sim.loadouts[0].weapon1).toBe('turret');
    for (let i = 0; i < 40; i++) stepMatch(m);
    expect(choosePreset(m, 1)).toBe(true);
    expect([m.presetIndex, m.sim.loadouts[0].weapon1, m.phaseTicks]).toEqual([1, 'blade', 40]);
    for (let i = 40; i < AIM_TICKS; i++) stepMatch(m);
    expect(m.phase).toBe('clash');
    play(m);
    expect(used(play(ghostMatch(s, FOE, 5))).slice(0, 3)).toEqual([2, 1, 0]);
  });

  it('moves to the next round within one second', () => {
    expect(ROUND_END_TICKS).toBeLessThanOrEqual(60);
    const m = ghostMatch(veteran(), FOE, 9);
    while (m.phase !== 'roundEnd') stepMatch(m);
    let ticks = 0;
    while ((m.phase as string) === 'roundEnd') { stepMatch(m); ticks++; }
    expect(ticks).toBeLessThanOrEqual(60);
    expect([m.phase, m.round]).toEqual(['aim', 2]);
  });

  it('gives the same rounds for the same seed and picks', () => {
    const run = (): string => {
      const m = play(ghostMatch(veteran(3), FOE, 77), (x) => { choosePreset(x, 2); });
      return `${hashSim(m.sim)} ${JSON.stringify(m.roundLog)}`;
    };
    expect(run()).toBe(run());
  });

  it('sums up the rounds of each preset exactly as logged', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const m = play(ghostMatch(veteran(3), FOE, seed));
      const rows = summarizeRounds(m.roundLog);
      expect(rows.reduce((a, r) => a + r.wins, 0)).toBe(m.wins[0]);
      expect(rows.reduce((a, r) => a + r.losses, 0)).toBe(m.wins[1]);
      for (const r of rows) expect(r.wins + r.losses).toBe(used(m).filter((i) => i === r.preset).length);
    }
  });

  it('takes the lost round out of the log for a second chance and locks its preset', () => {
    // the strongest built-in ghost: the starter ball loses to it
    const m = runMatch(ghostMatch(veteran(3), SEED_GHOSTS[29], 1));
    expect(m.winner).toBe(1);
    const n = m.roundLog.length, preset = m.presetIndex;
    expect(rescueMatch(m)).toBe(true);
    expect([m.roundLog.length, m.presetIndex, canChoosePreset(m, (preset + 1) % 3)]).toEqual([n - 1, preset, false]);
    play(m);
    expect(m.roundLog.length).toBeGreaterThanOrEqual(n);
  });
});

describe('presets', () => {
  it('turns an old save into a one-preset save called MAIN', () => {
    const s = sanitizeSave({ v: 2, base: 'iron', weapon1: 'blade', weapon2: null, aura: 'shield', wall: null }, 0);
    expect(s.presets).toEqual([{ id: 'p1', name: 'MAIN', base: 'iron', weapon1: 'blade', weapon2: null, aura: 'shield', wall: null }]);
    expect([s.activePreset, s.lineup]).toEqual([0, [0]]);
  });

  it('holds at most five and keeps each build apart from the equipped one', () => {
    const s = veteran();
    for (let i = 0; i < 8; i++) addPreset(s, i % 2 === 0);
    expect(s.presets).toHaveLength(PRESET_MAX);
    expect(new Set(s.presets.map((p) => p.id)).size).toBe(PRESET_MAX);
    expect([s.activePreset, s.lineup]).toEqual([4, [0, 1, 2, 3, 4]]);
    equip(s, 'glass');
    selectPreset(s, 0);
    expect([s.base, presetParts(s, 4).base]).toEqual(['heavy', 'glass']);
    expect(playerLoadout(s).base).toBe('heavy');
    expect(reload(s).presets).toEqual(s.presets);
  });

  it('cleans names: length, invisible characters and banned words', () => {
    expect(cleanPresetName('  Fro\u200bst   rush\u202e  ')).toBe('Frost rush');
    expect(Array.from(cleanPresetName('가'.repeat(30))!)).toHaveLength(12);
    for (const bad of ['', '   ', 'F.u.c.k', '씨발', 5, null]) expect(cleanPresetName(bad)).toBeNull();
    const s = veteran(2);
    expect(renamePreset(s, 1, 'MAIN')).toBe(true);
    expect(renamePreset(s, 1, ' ')).toBe(false);
    expect(s.presets.map((p) => p.name)).toEqual(['MAIN', 'MAIN']);
  });

  it('remaps the active preset and the lineup on delete', () => {
    const s = veteran(4);
    selectPreset(s, 2);
    equip(s, 'glass');
    swapLineup(s, 0, 3);
    expect(deletePreset(s, 0)).toBe(true);
    expect([s.activePreset, s.base, s.lineup]).toEqual([1, 'glass', [2, 0, 1]]);
    expect(deletePreset(s, 1)).toBe(true);
    expect([s.activePreset, s.base, s.lineup]).toEqual([1, 'heavy', [1, 0]]);
    expect(deletePreset(s, 1)).toBe(true);
    expect(deletePreset(s, 0)).toBe(false);
    expect([s.presets.length, s.activePreset, s.lineup]).toEqual([1, 0, [0]]);
    play(ghostMatch(s, FOE, 1));
  });

  it('survives broken preset data, dropping unowned parts and repeated ids', () => {
    const s = sanitizeSave({
      v: 2, base: 'iron', weapon1: 'blade', activePreset: 3, lineup: [3, 3, 99, 'x', 0],
      presets: [null, { id: 'a', name: '<>'.repeat(20), base: 'nope', weapon1: 'plasma', wall: 'shards' }, { id: 'a' }, { id: 'b', name: 'B', base: 'glass', weapon1: 'spike' }],
    }, 0);
    expect(s.presets.map((p) => [p.id, p.base, p.weapon1, p.wall])).toEqual([['a', 'heavy', 'blade', null], ['b', 'iron', 'blade', null]]);
    expect([s.activePreset, s.lineup]).toEqual([1, [1, 0]]);
    for (const raw of [{ v: 2, presets: 'x', lineup: {} }, { v: 2, presets: [], activePreset: -1 }, { v: 2, presets: [{}] }]) {
      expect(sanitizeSave(raw, 0).presets).toHaveLength(1);
    }
  });
});

describe('ghost lineups', () => {
  it('gives every built-in ghost three valid builds, the main one first', () => {
    for (const g of SEED_GHOSTS) {
      expect(g.lineup).toHaveLength(3);
      expect(g.lineup![0]).toEqual(g.build);
      for (const b of g.lineup!) {
        expect(sanitizeBuild(b)).toEqual(b);
        expect(b.levels).toEqual(g.build.levels);
      }
    }
  });

  it('reads both row shapes and publishes the player lineup', () => {
    const s = veteran(2);
    s.presets[1].base = 'glass';
    const row = ghostRow('11111111-1111-4111-8111-111111111111', 'me', s);
    const back = sanitizeGhost(row)!;
    expect(ghostLineup(back).map((l) => l.base)).toEqual(['heavy', 'glass']);
    // must stay inside the table limit with a full lineup
    expect(JSON.stringify(ghostRow('x', 'me', veteran(5)).build_json).length).toBeLessThan(1600);
    const old = sanitizeGhost({ player_id: 'x', nickname: 'old', build_json: { base: 'iron', weapon1: 'axe' } })!;
    expect(ghostLineup(old)).toHaveLength(1);
    const m = play(ghostMatch(veteran(), old, 4));
    expect(Math.max(...m.wins)).toBe(3);
  });
});
