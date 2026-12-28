import type { Loadout, SimState } from '../../src/game/sim/types';

export const L = (over: Partial<Loadout> = {}, lv = 1): Loadout => ({
  base: 'heavy', weapon1: 'blade', weapon2: null, aura: null, wall: null,
  levels: { base: lv, weapon1: lv, weapon2: lv, aura: lv, wall: lv }, hpScale: 1, dmgScale: 1,
  ...over,
});

export const heading = (b: { vx: number; vy: number }): number => Math.atan2(b.vy, b.vx);

export const allFinite = (s: SimState): boolean =>
  [...s.balls.flatMap((b) => [b.x, b.y, b.vx, b.vy, b.hp, b.shield]), ...s.projectiles.flatMap((p) => [p.x, p.y, p.vx, p.vy]), ...s.zones.flatMap((z) => [z.x, z.y, z.life])].every(Number.isFinite);
