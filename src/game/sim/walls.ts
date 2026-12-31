/** wall parts: triggers on wall contact and the zones they leave behind */
import { DT } from '../../config';
import { ARENA, DECOY_R, addShield, damage, emit, foeOf, heal, knock, lvOf, near, proc, retune, segHit, slow, yank } from './core';
import { WALLS } from './data';
import { next, range } from './rng';
import { shoot } from './weapons';
import type { BallEntity, SimState, Team, WallId, Zone } from './types';

export const MAX_ZONES_PER_KIND = 4;

interface ZoneSpec { r: number; life: number; fuse?: number; angle?: number }

function addZone(s: SimState, team: Team, kind: WallId, x: number, y: number, z: ZoneSpec): void {
  const mine = s.zones.filter((o) => o.team === team && o.kind === kind);
  if (mine.length >= MAX_ZONES_PER_KIND) s.zones.splice(s.zones.indexOf(mine[0]), 1);
  const r = z.r * (1 + (lvOf(s, team, 'wall') - 1) * 0.4);
  s.zones.push({ team, kind, x, y, r, life: z.life, maxLife: z.life, tick: 0, fuse: z.fuse ?? 0, angle: z.angle ?? 0 });
  emit(s, 'zone', x, y, team, 0, { color: WALLS[kind].color });
}

function spawnDecoy(s: SimState, b: BallEntity): void {
  if (s.balls.some((o) => o.decoy && o.team === b.team)) return;
  const a = next(s.rng) * Math.PI * 2;
  const hp = Math.round(30 * lvOf(s, b.team, 'wall'));
  const d: BallEntity = {
    ...b,
    decoy: true,
    x: Math.min(ARENA - DECOY_R, Math.max(DECOY_R, b.x + Math.cos(a) * 70)),
    y: Math.min(ARENA - DECOY_R, Math.max(DECOY_R, b.y + Math.sin(a) * 70)),
    vx: Math.cos(a), vy: Math.sin(a), r: DECOY_R, mass: 0.5, hp, maxHp: hp, shield: 0,
    slots: [{ ...b.slots[0] }, { ...b.slots[1] }],
    poisonT: 0, burnT: 0, slowT: 0, boostT: 0, charge: 0, contactCd: 0.3, life: 5,
  };
  retune(s, d);
  s.balls.push(d);
  emit(s, 'split', d.x, d.y, b.team);
}

/** fires the owner's wall part at the contact point (x,y) */
export function onWall(s: SimState, b: BallEntity, x: number, y: number): void {
  emit(s, 'wall', x, y, b.team);
  const id = s.loadouts[b.team].wall;
  if (!id || b.decoy || b.wallCd > 0) return;
  b.wallCd = WALLS[id].cd;
  const team = b.team;
  const mul = lvOf(s, team, 'wall');
  const foe = s.balls[foeOf(team)];
  const aim = Math.atan2(foe.y - y, foe.x - x);
  const inward = Math.atan2(ARENA / 2 - y, ARENA / 2 - x);
  const color = WALLS[id].color;
  // false when the trigger finds nothing to do
  const fired = !((id === 'charge' && b.charge >= 5)
    || (id === 'split' && s.balls.some((o) => o.decoy && o.team === team))
    || (id === 'lightning' && !near(foe, x, y, 300))
    || (id === 'magnetwall' && !near(foe, x, y, 340))
    || (id === 'healbounce' && b.hp >= b.maxHp)
    || (id === 'shieldbounce' && b.shield >= 22 * mul));
  if (fired) proc(s, team, 'wall');
  switch (id) {
    case 'shards':
      for (let i = 0; i < 3; i++) {
        const a = (i === 0 ? aim : inward) + range(s.rng, -0.7, 0.7) * (i === 0 ? 0.3 : 1);
        shoot(s, team, id, x, y, a, 430, 9, 3 * mul, 0.9);
      }
      emit(s, 'shot', x, y, team, 0, { color });
      break;
    case 'venom': addZone(s, team, id, x, y, { r: 72, life: 3.5 }); break;
    case 'web': addZone(s, team, id, x, y, { r: 76, life: 5 }); break;
    case 'firetrail': addZone(s, team, id, x, y, { r: 80, life: 2.6 }); break;
    case 'frostwall': addZone(s, team, id, x, y, { r: 90, life: 3 }); break;
    case 'turretwall': addZone(s, team, id, x, y, { r: 30, life: 3.2, fuse: 0.3 }); break;
    case 'bombwall': addZone(s, team, id, x, y, { r: 62, life: 6, fuse: 0.5 }); break;
    case 'gravitywell': addZone(s, team, id, x + Math.cos(inward) * 90, y + Math.sin(inward) * 90, { r: 100, life: 2.8, fuse: 0.3 }); break;
    case 'meteors':
      for (let i = 0; i < 3; i++) addZone(s, team, id, foe.x + range(s.rng, -90, 90), foe.y + range(s.rng, -90, 90), { r: 52, life: 1.4, fuse: 0.55 + i * 0.18 });
      break;
    case 'lasersweep': addZone(s, team, id, x, y, { r: 12, life: 0.8, fuse: 0.5, angle: aim }); break;
    case 'charge':
      if (b.charge < 5) b.charge++;
      break;
    case 'split': spawnDecoy(s, b); break;
    case 'lightning':
      if (near(foe, x, y, 300)) {
        emit(s, 'arc', x, y, team, 0, { x2: foe.x, y2: foe.y });
        damage(s, team, foe, 6.5 * mul, 'effect');
      }
      break;
    case 'bounceboost':
      b.boostT = 1.2;
      retune(s, b);
      emit(s, 'boost', x, y, team);
      break;
    case 'healbounce': heal(s, b, 5 * mul); break;
    case 'shieldbounce': addShield(s, b, 6 * mul, 22 * mul); break;
    case 'shockwave':
      emit(s, 'pulse', x, y, team, 150, { color });
      if (near(foe, x, y, 150)) { damage(s, team, foe, 8 * mul, 'effect'); knock(s, foe, x, y, 0.7); }
      break;
    case 'boomerangwall':
      shoot(s, team, id, x, y, aim, 440, 18, 6 * mul, 1.4, { pierce: true, turnAt: 0.65 });
      emit(s, 'shot', x, y, team, 0, { color });
      break;
    case 'magnetwall':
      if (near(foe, x, y, 340)) {
        yank(s, foe, x, y);
        damage(s, team, foe, 4 * mul, 'effect');
      } else b.wallCd = 0.2;
      break;
    case 'goldwall':
      s.sparks[team] += 1;
      emit(s, 'gold', x, y, team, 1);
      shoot(s, team, id, x, y, aim, 520, 8, 2.5 * mul, 0.9);
      break;
  }
}

/** one-shot zones: explode, then vanish */
function blast(s: SimState, z: Zone, dmg: number): void {
  emit(s, 'explode', z.x, z.y, z.team, z.r);
  for (const b of s.balls) {
    if (b.team === z.team || b.hp <= 0 || !near(b, z.x, z.y, z.r)) continue;
    damage(s, z.team, b, dmg * lvOf(s, z.team, 'wall'), 'effect');
    knock(s, b, z.x, z.y, 0.6);
  }
  z.life = 0;
}

export function updateZones(s: SimState): void {
  for (let i = s.zones.length - 1; i >= 0; i--) {
    const z = s.zones[i];
    z.life -= DT;
    z.tick = Math.max(0, z.tick - DT);
    z.fuse = Math.max(0, z.fuse - DT);
    const mul = lvOf(s, z.team, 'wall');
    const enemies = s.balls.filter((b) => b.team !== z.team && b.hp > 0);
    const inside = (b: BallEntity): boolean => near(b, z.x, z.y, z.r * 0.8);
    if (z.fuse <= 0 && z.life > 0) switch (z.kind) {
      case 'venom':
      case 'firetrail':
      case 'frostwall': {
        const t = enemies.filter(inside);
        for (const b of t) if (z.kind === 'frostwall') slow(s, b, 0.6);
        if (z.tick <= 0 && t.length) {
          z.tick = 0.4;
          for (const b of t) {
            damage(s, z.team, b, (z.kind === 'venom' ? 2.4 : z.kind === 'firetrail' ? 3 : 1.4) * mul, 'dot');
            if (z.kind === 'firetrail') { b.burnT = 1; b.burnDps = 3 * mul; }
          }
        }
        break;
      }
      case 'web':
        for (const b of enemies) if (inside(b)) slow(s, b, 1.5);
        break;
      case 'turretwall':
        if (z.tick <= 0 && enemies.length) {
          z.tick = 0.7;
          const f = enemies[0];
          shoot(s, z.team, z.kind, z.x, z.y, Math.atan2(f.y - z.y, f.x - z.x), 480, 9, 3.2 * mul, 1.2);
          emit(s, 'shot', z.x, z.y, z.team, 0, { color: WALLS.turretwall.color });
        }
        break;
      case 'bombwall':
        if (enemies.some(inside)) blast(s, z, 14);
        break;
      case 'meteors':
        blast(s, z, 7);
        break;
      case 'gravitywell':
        for (const b of enemies) {
          if (z.tick > 0 || !near(b, z.x, z.y, z.r)) continue;
          z.tick = 0.8;
          yank(s, b, z.x, z.y);
          damage(s, z.team, b, 4 * mul, 'effect');
        }
        break;
      case 'lasersweep':
        if (z.tick <= 0) {
          z.tick = 9;
          const x2 = z.x + Math.cos(z.angle) * 900, y2 = z.y + Math.sin(z.angle) * 900;
          emit(s, 'beam', z.x, z.y, z.team, z.r, { x2, y2, color: WALLS.lasersweep.color });
          for (const b of enemies) if (segHit(z.x, z.y, x2, y2, b, z.r)) damage(s, z.team, b, 9 * mul, 'effect');
        }
        break;
      default:
        break;
    }
    if (z.life <= 0) s.zones.splice(i, 1);
  }
}
