/** body parts that act over time; the on-hit ones (shadow, stone, gold, reactive, resonance, leech) live in core.ts */
import { DT } from '../../config';
import { addShield, damage, emit, foeOf, heal, lvOf, near, passiveProc, proc, slow, yank } from './core';
import type { BallEntity, SimState } from './types';

/** reach beyond the ball surface of the area auras, also used to draw them */
export const AURA_REACH = { flamecloak: 46, icemantle: 80, coil: 62, toxic: 92, gravity: 130, magnet: 210 } as const;

/** seconds between two activations of the body parts that run on a clock */
export const AURA_PERIOD = { shield: 5, coil: 0.7, regen: 1, magnet: 3, gravity: 0.6, sanctuary: 6 } as const;

export function updateAura(s: SimState, me: BallEntity): void {
  const l = s.loadouts[me.team];
  if (!l.aura) return;
  const mul = lvOf(s, me.team, 'aura');
  const foe = s.balls[foeOf(me.team)];
  const inReach = (reach: number): boolean => foe.hp > 0 && near(foe, me.x, me.y, me.r + reach);
  me.auraT += DT;
  const every = (seconds: number): boolean => {
    if (me.auraT < seconds) return false;
    me.auraT = 0;
    return true;
  };
  /** an area effect that works every tick reports itself now and then */
  const held = (): void => passiveProc(s, me.team, 'aura', 0.9);
  switch (l.aura) {
    case 'shield':
      if (every(AURA_PERIOD.shield)) {
        if (me.shield < 24 * mul) proc(s, me.team, 'aura');
        addShield(s, me, 16 * mul, 24 * mul);
      }
      break;
    case 'flamecloak':
      if (inReach(AURA_REACH.flamecloak)) { foe.burnT = Math.max(foe.burnT, 1.2); foe.burnDps = 5 * mul; held(); }
      break;
    case 'icemantle':
      if (inReach(AURA_REACH.icemantle)) { slow(s, foe, 0.4); held(); }
      break;
    case 'coil':
      if (me.auraT >= AURA_PERIOD.coil && inReach(AURA_REACH.coil)) {
        me.auraT = 0;
        emit(s, 'arc', me.x, me.y, me.team, 0, { x2: foe.x, y2: foe.y, part: l.aura, slot: 'aura' });
        proc(s, me.team, 'aura');
        damage(s, me.team, foe, 4 * mul, 'effect');
      }
      break;
    case 'regen':
      if (every(AURA_PERIOD.regen)) {
        if (me.hp < me.maxHp) proc(s, me.team, 'aura');
        heal(s, me, 3 * mul);
      }
      break;
    case 'magnet':
      if (me.auraT >= AURA_PERIOD.magnet && inReach(AURA_REACH.magnet)) {
        me.auraT = 0;
        proc(s, me.team, 'aura');
        yank(s, foe, me.x, me.y);
      }
      break;
    case 'gravity':
      if (inReach(AURA_REACH.gravity)) {
        slow(s, foe, 0.25);
        if (every(AURA_PERIOD.gravity)) { proc(s, me.team, 'aura'); damage(s, me.team, foe, 2.6 * mul, 'effect'); }
      }
      break;
    case 'toxic':
      if (inReach(AURA_REACH.toxic)) { foe.poisonT = Math.max(foe.poisonT, 1.6); foe.poisonDps = 3.5 * mul; held(); }
      break;
    case 'sanctuary':
      if (every(AURA_PERIOD.sanctuary)) {
        me.poisonT = me.burnT = me.slowT = 0;
        proc(s, me.team, 'aura');
        heal(s, me, 14 * mul);
        emit(s, 'pulse', me.x, me.y, me.team, 40, { color: '#fff1b8', part: l.aura, slot: 'aura' });
      }
      break;
    case 'berserk':
      if (me.hp <= me.maxHp * 0.5) passiveProc(s, me.team, 'aura', 2);
      break;
    default:
      break;
  }
}
