// Balance probe: npx vite-node scripts/horde_probe.ts
// Runs builds through the horde with the buttons pressed as soon as they are affordable.
import { buyTech, buyUpgrade, createHorde, goalOf, runSeconds, stepHorde, upgradeTarget } from '../src/game/sim/horde';
import type { Loadout } from '../src/game/sim/types';

const L = (over: Partial<Loadout>, lv: number): Loadout => ({
  base: 'heavy', weapon1: 'blade', weapon2: 'spike', aura: 'shield', wall: null,
  levels: { base: lv, weapon1: lv, weapon2: lv, aura: lv, wall: lv }, hpScale: 1, dmgScale: 1, ...over,
});
const builds: [string, Loadout][] = [
  ['starter', L({}, 1)],
  ['starter lv3', L({}, 3)],
  ['turret/regen', L({ base: 'speed', weapon1: 'turret', weapon2: null, aura: 'regen' }, 1)],
  ['iron saw/shock', L({ base: 'iron', weapon1: 'saw', weapon2: 'shock', aura: 'thorns', wall: 'venom' }, 3)],
  ['vamp scythe/bomb', L({ base: 'vamp', weapon1: 'scythe', weapon2: 'bomb', aura: 'vampaura', wall: 'shockwave' }, 5)],
  ['glass laser/lance', L({ base: 'glass', weapon1: 'laser', weapon2: 'lance', aura: 'shadow', wall: 'meteors' }, 3)],
];
for (const [name, l] of builds) {
  const rows = [0, 1, 2].map((runIndex) => {
    const h = createHorde(l, { runIndex, cap: 80 });
    while (h.phase === 'run' && h.tick < 60 * 60 * 10) {
      stepHorde(h);
      if (upgradeTarget(h) !== null) buyUpgrade(h);
      buyTech(h);
    }
    return `${h.kills}/${goalOf(h)} ${runSeconds(h)}s w${h.wave} up${h.upgrades} tech${h.techs}`;
  });
  console.log(name.padEnd(20), rows.join(' | '));
}
