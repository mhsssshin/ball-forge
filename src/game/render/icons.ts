/** picture of any part, centred at (x,y); `s` = half size */
import { categoryOf } from '../sim/data';
import type { AuraId, BaseId, PartId, WallId, WeaponId } from '../sim/types';
import { IDLE_AURA, drawAura } from './auraArt';
import { drawBall } from './balls';
import { drawWallIcon } from './wallArt';
import { drawWeaponIcon } from './weaponArt';

export function drawPartIcon(c: CanvasRenderingContext2D, id: PartId, x: number, y: number, s: number): void {
  const kind = categoryOf(id);
  if (kind === 'base') drawBall(c, x, y, s * 0.78, { base: id as BaseId, look: 0.6 });
  else if (kind === 'weapon') drawWeaponIcon(c, id as WeaponId, x, y, s);
  else if (kind === 'wall') drawWallIcon(c, id as WallId, x, y, s);
  else {
    // a body part is shown on a plain grey ball so that only the part differs
    c.save();
    c.translate(x, y);
    c.scale(s / 50, s / 50);
    drawAura(c, id as AuraId, 0, 0, 28, 1.3, 'under', IDLE_AURA, false);
    drawBall(c, 0, 0, 28, { base: 'iron', look: 0.6 });
    drawAura(c, id as AuraId, 0, 0, 28, 1.3, 'over', IDLE_AURA, false);
    c.restore();
  }
}
