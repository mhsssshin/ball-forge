/** how far each equipped part is toward its next activation, read from the values the sim itself uses */
import { AURA_PERIOD } from './auras';
import { REACTIVE_CD } from './core';
import { WALLS, WEAPONS } from './data';
import type { SimState, SlotId, Team } from './types';
import { weaponCooldown } from './weapons';

const unit = (v: number): number => Math.max(0, Math.min(1, v));

/** 0 = just went off, 1 = ready. Parts without a clock (the base balls, passive body parts) are always 1. */
export function cooldown01(s: SimState, team: Team, slot: SlotId): number {
  const l = s.loadouts[team];
  const b = s.balls[team];
  if (slot === 'base') return 1;
  if (slot === 'wall') return l.wall ? unit(1 - b.wallCd / WALLS[l.wall].cd) : 1;
  if (slot === 'aura') {
    if (l.aura === 'reactive') return unit(1 - b.auraCd / REACTIVE_CD);
    const period = l.aura ? (AURA_PERIOD as Partial<Record<string, number>>)[l.aura] : undefined;
    return period ? unit(b.auraT / period) : 1;
  }
  const i = slot === 'weapon1' ? 0 : 1;
  const id = i === 0 ? l.weapon1 : l.weapon2;
  if (!id) return 1;
  const w = WEAPONS[id];
  const st = b.slots[i];
  const cd = weaponCooldown(s, b, w);
  // contact weapons rest after a hit; guns, beams, pulses and bombs fire on a clock
  if (w.kind === 'orbit' || w.kind === 'swing' || w.kind === 'thrust' || w.kind === 'ring') return unit(1 - st.cd / cd);
  // a bomb also goes off after four bumps
  return unit(Math.max(st.timer / cd, w.kind === 'bomb' ? st.bumps / 4 : 0));
}
