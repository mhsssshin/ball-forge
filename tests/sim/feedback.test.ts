// what the player sees: a number for every point of damage, and which part went off and when it is ready again
import { describe, expect, it } from 'vitest';
import { DAMAGE_COLORS, Fx, MAX_TEXTS, NUM_MIN, damageText } from '../../src/game/render/fx';
import { abilityCells, battleLayout, computeView, overlaps } from '../../src/game/render/layout';
import { AURA_IDS, WALL_IDS, WEAPON_IDS } from '../../src/game/sim/data';
import { cooldown01, createSim, damage, launchBall, onWall, stepSim, updateAura, updateWeapons } from '../../src/game/sim/physics';
import type { Loadout, SimEvent, SimState, SlotId } from '../../src/game/sim/types';
import { L } from './helpers';

function duel(a = L(), b = L(), gap = 140): SimState {
  const s = createSim(a, b, 1);
  Object.assign(s.balls[0], { x: 230, y: 300 });
  Object.assign(s.balls[1], { x: 230 + gap, y: 300 });
  return s;
}

const shown = (s: SimState) => {
  const fx = new Fx();
  fx.consume(s.events, s);
  return fx.texts.filter((t) => t.damage);
};

const procs = (s: SimState): SimEvent[] => s.events.filter((e) => e.type === 'proc');

describe('damage numbers', () => {
  it('shows one for every hit, however small, at a readable size', () => {
    for (const amount of [0.04, 0.3, 1, 7.4, 60]) {
      const s = duel(L({ base: 'vamp' }), L({ base: 'vamp' }));
      damage(s, 0, s.balls[1], amount, 'weapon');
      const [t] = shown(s);
      expect(t.value).toBe(damageText(amount));
      expect(t.value).not.toBe('0');
      expect(t.color).toBe(DAMAGE_COLORS.theirs);
      expect(t.size).toBeGreaterThanOrEqual(NUM_MIN);
    }
  });
  it('colours what the player takes, poison and what a shield soaks', () => {
    const s = duel(L({ base: 'vamp', aura: 'shield' }), L({ base: 'vamp' }));
    damage(s, 1, s.balls[0], 10, 'weapon');
    expect(shown(s).map((t) => [t.value, t.color])).toEqual([['10', DAMAGE_COLORS.block]]);
    s.events.length = 0;
    damage(s, 1, s.balls[0], 10, 'dot');
    expect(shown(s).map((t) => [t.value, t.color])).toEqual([['6', DAMAGE_COLORS.block], ['4', DAMAGE_COLORS.dot]]);
    s.events.length = 0;
    damage(s, 1, s.balls[0], 5, 'weapon');
    expect(shown(s)[0].color).toBe(DAMAGE_COLORS.mine);
  });
  it('covers no ball and, while there is room, no other new number', () => {
    const s = duel(L({ base: 'vamp' }), L({ base: 'vamp' }), 130);
    for (let i = 0; i < 6; i++) damage(s, 0, s.balls[1], 8, 'weapon');
    const texts = shown(s);
    expect(texts).toHaveLength(6);
    for (const t of texts) for (const b of s.balls) expect(Math.hypot(t.x - b.x, t.y - b.y)).toBeGreaterThan(b.r);
    for (const [i, a] of texts.entries()) for (const b of texts.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(20);
  });
  it('is capped, and the newest hit is still shown', () => {
    const s = duel(L({ base: 'vamp' }), L({ base: 'vamp', hpScale: 50 }));
    const fx = new Fx();
    for (let i = 0; i < 100; i++) damage(s, 0, s.balls[1], 2, 'weapon');
    damage(s, 0, s.balls[1], 33, 'weapon');
    fx.consume(s.events, s);
    expect(fx.texts).toHaveLength(MAX_TEXTS);
    expect(fx.texts[fx.texts.length - 1].value).toBe('33');
    expect(MAX_TEXTS).toBeGreaterThanOrEqual(36);
    expect(MAX_TEXTS).toBeLessThanOrEqual(40);
  });
});

/** runs until the player's part in `slot` reports itself */
function goesOff(loadout: Partial<Loadout>, slot: SlotId): SimEvent | undefined {
  for (const seed of [3, 11, 29, 41]) {
    const s = createSim(L({ ...loadout, hpScale: 20 }), L({ base: 'vamp', weapon1: 'turret', weapon2: 'blade', hpScale: 20 }), seed);
    s.balls[0].hp = s.balls[0].maxHp * 0.45;
    launchBall(s, 0, -1.9 + seed * 0.03);
    launchBall(s, 1, 1.1);
    for (let i = 0; i < 1800; i++) {
      stepSim(s);
      const e = procs(s).find((p) => p.team === 0 && p.slot === slot);
      if (e) return e;
    }
  }
  return undefined;
}

describe('part activations', () => {
  it.each(WEAPON_IDS)('weapon %s reports itself from either slot', (id) => {
    expect(goesOff({ weapon1: id }, 'weapon1')?.part).toBe(id);
    expect(goesOff({ weapon1: 'blade', weapon2: id }, 'weapon2')?.part).toBe(id);
  });
  it.each(WALL_IDS)('wall part %s reports itself', (id) => {
    expect(goesOff({ wall: id }, 'wall')?.part).toBe(id);
  });
  // booster only changes speed until the balls collide; it reports on the collision bonus
  it.each(AURA_IDS)('body part %s reports itself', (id) => {
    expect(goesOff({ aura: id }, 'aura')?.part).toBe(id);
  });
  it('a wall part that finds nothing to do stays quiet', () => {
    const s = duel(L({ wall: 'lightning' }), L(), 300);
    Object.assign(s.balls[1], { x: 560, y: 560 });
    onWall(s, s.balls[0], 0, 0);
    expect(procs(s)).toHaveLength(0);
  });
  it('the icon pops for the team that used it, and floats only for the player', () => {
    const s = duel(L({ wall: 'shards' }), L({ wall: 'web' }), 300);
    onWall(s, s.balls[0], 0, 300);
    onWall(s, s.balls[1], 600, 300);
    const fx = new Fx();
    fx.consume(s.events, s);
    expect(fx.lastProc).toEqual(['shards', 'web']);
    expect(fx.pops[0].wall).toBeGreaterThan(0);
    expect(fx.pops[1].wall).toBeGreaterThan(0);
    expect(fx.floats.map((f) => f.part)).toEqual(['shards']);
    fx.update(1);
    expect([fx.pops[0].wall, fx.floats.length]).toEqual([0, 0]);
  });
});

describe('cooldown gauges', () => {
  /** drops to 0 when the part goes off, then only rises until it is ready again */
  function cycle(s: SimState, slot: SlotId, start: () => void, step: () => void): void {
    start();
    let last = cooldown01(s, 0, slot);
    expect(last).toBeLessThan(0.05);
    for (let i = 0; i < 600 && last < 1; i++) {
      step();
      const now = cooldown01(s, 0, slot);
      expect(now).toBeGreaterThanOrEqual(last);
      last = now;
    }
    expect(last).toBe(1);
  }
  it('a contact weapon refills from its own hit cooldown', () => {
    const s = duel(L({ weapon1: 'spike' }), L({ hpScale: 20 }), 125);
    cycle(s, 'weapon1', () => updateWeapons(s, s.balls[0]), () => { s.balls[1].x = 600; updateWeapons(s, s.balls[0]); });
  });
  it('a gun follows its fire clock', () => {
    const s = duel(L({ weapon1: 'turret' }), L(), 300);
    expect(cooldown01(s, 0, 'weapon1')).toBe(0);
    for (let i = 0; i < 57; i++) updateWeapons(s, s.balls[0]);
    expect(cooldown01(s, 0, 'weapon1')).toBeCloseTo(0.5, 1);
    for (let i = 0; i < 58; i++) updateWeapons(s, s.balls[0]);
    expect(s.projectiles).toHaveLength(2);
    expect(cooldown01(s, 0, 'weapon1')).toBeLessThan(0.05);
  });
  it('a wall part refills over its own cooldown', () => {
    const s = duel(L({ wall: 'web' }), L(), 300);
    cycle(s, 'wall', () => onWall(s, s.balls[0], 0, 300), () => stepSim(s));
  });
  it('a clocked body part and the reactive armour do too', () => {
    const regen = duel(L({ aura: 'regen' }), L());
    expect(cooldown01(regen, 0, 'aura')).toBe(0);
    for (let i = 0; i < 30; i++) updateAura(regen, regen.balls[0]);
    expect(cooldown01(regen, 0, 'aura')).toBeCloseTo(0.5, 1);
    const s = duel(L({ aura: 'reactive', hpScale: 20 }), L(), 300);
    cycle(s, 'aura', () => damage(s, 1, s.balls[0], 30, 'weapon'), () => stepSim(s));
  });
  it('parts without a clock are always ready', () => {
    const s = duel(L({ aura: 'stone' }), L());
    expect([cooldown01(s, 0, 'base'), cooldown01(s, 0, 'aura')]).toEqual([1, 1]);
  });
});

describe('ability bar layout', () => {
  it.each([[390, 844], [844, 390], [907, 510], [1280, 720], [370, 208], [390, 660]])('fits inside both fighter panels at %ix%i', (w, h) => {
    const L2 = battleLayout(computeView(w, h));
    for (const panel of [L2.player, L2.enemy]) {
      const cells = abilityCells(panel);
      expect(cells).toHaveLength(5);
      for (const [i, c] of cells.entries()) {
        expect(c.w).toBeGreaterThanOrEqual(18);
        expect(c.x).toBeGreaterThanOrEqual(panel.x);
        expect(c.x + c.w).toBeLessThanOrEqual(panel.x + panel.w);
        // under the hp bar
        expect(c.y).toBeGreaterThanOrEqual(panel.y + 46);
        expect(c.y + c.h).toBeLessThanOrEqual(panel.y + panel.h);
        for (const other of cells.slice(i + 1)) expect(overlaps(c, other)).toBe(false);
      }
    }
    for (const other of [L2.arena, L2.mode, L2.forge, L2.pvp, L2.sound, L2.stage, L2.prev, L2.next, L2.enemy]) expect(overlaps(L2.player, other)).toBe(false);
  });
});
