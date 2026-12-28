import { describe, expect, it } from 'vitest';
import { SEED_GHOSTS, cleanNickname, mergePool, pickGhost, sanitizeBuild, sanitizeGhost } from '../../src/game/sim/ghost';
import { DEFENSE_SWING_CAP, applyPvpResult, claimOffline, computeOffline, defaultSave, sanitizeSave } from '../../src/game/sim/meta';
import { TIERS, applyBattle, defaultRank, ratingDelta, resolveTier, tierGap } from '../../src/game/sim/rank';
import { makeRng } from '../../src/game/sim/rng';

const HOUR = 3_600_000;
const T0 = 1_800_000_000_000;
const stats = (rating: number, wins: number, losses = 0) => ({ rating, wins, losses });

describe('tiers', () => {
  it('has six in order with the reward multipliers', () => {
    expect(TIERS.map((t) => t.id)).toEqual(['bronze', 'silver', 'gold', 'platinum', 'diamond', 'master']);
    expect(TIERS.map((t) => t.bonus)).toEqual([1, 1.2, 1.45, 1.75, 2.1, 2.5]);
  });
  it.each([
    ['silver', 1100, 3, 9], ['gold', 1250, 8, 20], ['platinum', 1400, 16, 16], ['diamond', 1550, 28, 22], ['master', 1700, 45, 30],
  ] as const)('promotes to %s exactly at its line', (tier, rating, wins, losses) => {
    expect(resolveTier('bronze', stats(rating, wins, losses))).toBe(tier);
    expect(resolveTier('bronze', stats(rating - 1, wins, losses))).not.toBe(tier);
    expect(resolveTier('bronze', stats(rating, wins - 1, losses))).not.toBe(tier);
  });
  it('needs the win rate from platinum up', () => {
    expect(resolveTier('bronze', stats(1400, 16, 17))).toBe('gold');
    expect(resolveTier('bronze', stats(1550, 28, 24))).toBe('platinum');
    expect(resolveTier('bronze', stats(1700, 45, 31))).toBe('diamond');
  });
  it('keeps a held tier a little below the line, then drops it', () => {
    expect(resolveTier('silver', stats(1060, 3))).toBe('silver');
    expect(resolveTier('silver', stats(1059, 3))).toBe('bronze');
    expect(resolveTier('master', stats(1400, 50, 20))).toBe('platinum');
  });
  it('Elo favours upsets and always moves at least one point', () => {
    expect(ratingDelta(1000, 1000, true)).toBe(16);
    expect(ratingDelta(1000, 1000, false)).toBe(-16);
    expect(ratingDelta(1000, 1400, true)).toBeGreaterThan(16);
    expect(ratingDelta(2000, 500, true)).toBe(1);
    expect(ratingDelta(500, 2000, false)).toBe(-1);
  });
  it('a run of wins climbs from bronze and records them', () => {
    let r = defaultRank();
    for (let i = 0; i < 8; i++) r = applyBattle(r, r.rating, true);
    expect(r).toMatchObject({ rating: 1128, wins: 8, losses: 0, tier: 'silver' });
  });
  it('reports what is left to the next tier', () => {
    expect(tierGap(defaultRank())).toMatchObject({ rating: 100, wins: 3, progress: 0 });
    expect(tierGap(defaultRank()).next!.id).toBe('silver');
    expect(tierGap({ rating: 1800, wins: 60, losses: 10, tier: 'master' })).toMatchObject({ next: null, progress: 1 });
  });
});

describe('ghost pool', () => {
  it('ships 30 varied built-in ghosts across all six tiers', () => {
    expect(SEED_GHOSTS.length).toBeGreaterThanOrEqual(24);
    expect(new Set(SEED_GHOSTS.map((g) => g.tier)).size).toBe(6);
    expect(new Set(SEED_GHOSTS.map((g) => g.playerId)).size).toBe(SEED_GHOSTS.length);
    expect(new Set(SEED_GHOSTS.map((g) => JSON.stringify(g.build))).size).toBe(SEED_GHOSTS.length);
    for (const g of SEED_GHOSTS) {
      expect(sanitizeBuild(g.build)).toEqual(g.build);
      expect(cleanNickname(g.nickname)).toBe(g.nickname);
    }
  });
  it('mostly matches ghosts near the player rating, deterministically', () => {
    const r = makeRng(5);
    let near = 0;
    for (let i = 0; i < 400; i++) if (Math.abs(pickGhost(SEED_GHOSTS, 1300, 'gold', r).rating - 1300) <= 150) near++;
    expect(near / 400).toBeGreaterThan(0.75);
    expect(pickGhost(SEED_GHOSTS, 1000, 'bronze', makeRng(9))).toBe(pickGhost(SEED_GHOSTS, 1000, 'bronze', makeRng(9)));
  });
  it('rejects or repairs rows from the network', () => {
    expect(sanitizeGhost(null)).toBeNull();
    expect(sanitizeGhost({ player_id: 'x', nickname: 'ok', build_json: { base: 'nope', weapon1: 'blade' } })).toBeNull();
    const g = sanitizeGhost({ player_id: 'x', nickname: '  a\u202eb\ncd  ', build_json: { base: 'iron', weapon1: 'axe', aura: 'junk', levels: { weapon1: 99 } }, rating: 9e9, wins: -4, tier: 'master' });
    expect(g).toMatchObject({ nickname: 'abcd', rating: 4000, wins: 0, tier: 'bronze', source: 'online' });
    expect(g!.build).toMatchObject({ aura: null, weapon2: null, wall: null });
    expect(g!.build.levels.weapon1).toBe(5);
  });
  it('limits nickname length and refuses empty ones', () => {
    expect(Array.from(cleanNickname('가'.repeat(40))!)).toHaveLength(16);
    expect(cleanNickname(' \u200b ')).toBeNull();
    expect(cleanNickname(12)).toBeNull();
  });
  it('merges online rows with the built-in ones and leaves the player out', () => {
    const mine = { ...SEED_GHOSTS[0], playerId: 'me' };
    const other = { ...SEED_GHOSTS[0], playerId: 'other' };
    const pool = mergePool([mine, other, other], 'me');
    expect(pool).toHaveLength(SEED_GHOSTS.length + 1);
    expect(pool.some((g) => g.playerId === 'me')).toBe(false);
  });
});

describe('PvP rewards', () => {
  it('moves the ranking and pays coins without touching the champion ladder', () => {
    const s = defaultSave(T0);
    const r = applyPvpResult(s, { ...SEED_GHOSTS[3], rating: 1000 }, true);
    expect(r).toMatchObject({ coins: 60, delta: 16, tierBefore: 'bronze', tierAfter: 'bronze' });
    expect(s).toMatchObject({ coins: 60, wins: 0, unlocked: 1, pvp: { rating: 1016, wins: 1, losses: 0 } });
    expect(applyPvpResult(s, { ...SEED_GHOSTS[3], rating: 1000 }, false).delta).toBeLessThan(0);
  });
  it('round-trips the ranking through a save and defaults it for old saves', () => {
    const s = defaultSave(T0);
    s.pvp = { rating: 1300, wins: 9, losses: 3, tier: 'gold' };
    expect(sanitizeSave(JSON.parse(JSON.stringify(s)), T0).pvp).toEqual(s.pvp);
    expect(sanitizeSave({ v: 2, coins: 5 }, T0)).toMatchObject({ pvp: defaultRank(), pending: null });
  });
});

describe('offline defence report', () => {
  const player = () => {
    const s = defaultSave(T0);
    s.onboarded = true;
    return s;
  };
  it('records rating, tier and the rivals from simulated battles', () => {
    const s = player();
    const rep = computeOffline(s, T0 + 2 * HOUR)!;
    expect(rep.wins + rep.losses).toBe(12);
    expect(rep.rivals.length).toBeGreaterThanOrEqual(1);
    expect(rep.rivals.length).toBeLessThanOrEqual(3);
    expect(Math.abs(rep.ratingAfter - rep.ratingBefore)).toBeLessThanOrEqual(DEFENSE_SWING_CAP);
    expect(rep.coins).toBe(rep.wins * 6 + rep.losses * 2);
    expect(s.pvp).toEqual(defaultRank());
    claimOffline(s, rep, T0 + 2 * HOUR);
    expect(s.pvp).toMatchObject({ rating: rep.ratingAfter, wins: rep.wins, losses: rep.losses, tier: rep.tierAfter });
    expect(s.scrap).toBe(rep.scrap);
  });
  it('multiplies the reward by the tier held while away', () => {
    const s = player();
    s.pvp = { rating: 1750, wins: 60, losses: 20, tier: 'master' };
    const rep = computeOffline(s, T0 + 8 * HOUR)!;
    expect(rep.coins).toBe(Math.round((rep.wins * 6 + rep.losses * 2) * 2.5));
    expect(rep.scrap).toBe(Math.round(rep.wins * 1.25));
  });
  it('doubles coins and scrap but never the rating', () => {
    const a = player(), b = player();
    const rep = computeOffline(a, T0 + 3 * HOUR)!;
    claimOffline(a, rep, T0, false);
    claimOffline(b, rep, T0, true);
    expect(b.coins).toBe(a.coins * 2);
    expect(b.pvp).toEqual(a.pvp);
  });
  it('keeps an uncollected report through a reload, so it cannot be rerolled', () => {
    const s = player();
    s.pending = computeOffline(s, T0 + HOUR);
    const again = sanitizeSave(JSON.parse(JSON.stringify(s)), T0 + 2 * HOUR);
    expect(computeOffline(again, T0 + 9 * HOUR)).toEqual(s.pending);
    claimOffline(again, again.pending!, T0 + 9 * HOUR);
    expect(again.pending).toBeNull();
    expect(computeOffline(again, T0 + 9 * HOUR)).toBeNull();
  });
  it('works against a given pool', () => {
    const rep = computeOffline(player(), T0 + HOUR, [SEED_GHOSTS[0]])!;
    expect(rep.rivals).toEqual([SEED_GHOSTS[0].nickname]);
  });
});
