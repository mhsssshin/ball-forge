/** the gear button and the settings dialog */
import { TEXT } from '../i18n';
import { getLang } from '../i18n';
import { FONT, outlined } from './fx';
import { settingsLayout, type Rect, type View } from './layout';
import type { App } from './screens';
import { INK, circle, ink } from './shapes';
import { box, type Ui } from './ui';

type C = CanvasRenderingContext2D;

export function drawGearIcon(c: C, x: number, y: number, r: number): void {
  c.save();
  c.translate(x, y);
  c.beginPath();
  for (let i = 0; i < 32; i++) {
    const a = (i * Math.PI) / 16, d = i % 4 < 2 ? r : r * 0.74;
    c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * d, Math.sin(a) * d);
  }
  c.closePath();
  ink(c, '#f1ebff', 2);
  circle(c, 0, 0, r * 0.32);
  ink(c, '#463a6c', 2);
  c.restore();
}

/** a button with the gear, and the word beside it where there is room */
export function gearButton(c: C, ui: Ui, id: string, r: Rect, tap: () => void): void {
  const wide = r.w >= 100;
  ui.button(c, id, r, '', tap, { fill: '#6a58a0' });
  const cy = r.y + r.h / 2 - 2;
  drawGearIcon(c, wide ? r.x + 22 : r.x + r.w / 2, cy, Math.min(13, r.h * 0.3));
  if (wide) outlined(c, TEXT.settings, r.x + r.w / 2 + 12, cy + 1, 15, '#fff', r.w - 48);
}

export function drawSettings(c: C, v: View, ui: Ui, app: App): void {
  const L = settingsLayout(v);
  const { panel: p, slider: s } = L;
  const cx = p.x + p.w / 2, vol = app.save.sfxVol;
  c.fillStyle = '#0b0712bb';
  c.fillRect(0, 0, v.W, v.H);
  ui.region('dim', { x: 0, y: 0, w: 0, h: 0 }, 1);
  box(c, p, '#3a2c58', 20, 6);
  outlined(c, TEXT.settings, cx, p.y + 28, 24, '#ffd23f', p.w - 24);
  outlined(c, TEXT.language, cx, p.y + 60, FONT.body, '#d9cff2', p.w - 24);
  (['en', 'ko'] as const).forEach((l, i) => ui.button(c, `lang-${l}`, L.lang[i], l.toUpperCase(), () => app.setLanguage(l), { size: 18, selected: getLang() === l, fill: getLang() === l ? '#d0662c' : '#54467e' }, 1));
  outlined(c, TEXT.sfxVolume(vol), cx, p.y + 140, FONT.body, app.save.muted ? '#8a78b8' : '#d9cff2', p.w - 24);
  ui.region('volume', s, 1);
  const track = { x: s.x + 12, y: s.y + 14, w: s.w - 24, h: 12 };
  box(c, track, INK, 6, 3);
  c.fillStyle = app.save.muted ? '#6a6480' : '#5dffb0';
  c.fillRect(track.x + 3, track.y + 3, ((track.w - 6) * vol) / 100, track.h - 6);
  c.fillStyle = '#8a78b8';
  for (let i = 0; i <= 10; i++) c.fillRect(track.x + (track.w * i) / 10 - 1, s.y + 31, 2, 7);
  circle(c, track.x + (track.w * vol) / 100, track.y + track.h / 2, 12); ink(c, '#ffd23f', 3);
  ui.button(c, 'mute', L.mute, app.save.muted ? TEXT.unmute : TEXT.mute, () => app.toggleMute(), { size: 16, fill: app.save.muted ? '#b8476f' : '#3f6a9a' }, 1);
  ui.button(c, 'round-test', L.test, TEXT.roundTest(app.save.quick), () => app.toggleMode(), { size: 15, selected: app.save.quick, fill: app.save.quick ? '#d0662c' : '#54467e' }, 1);
  ui.button(c, 'settings-close', L.close, TEXT.close, () => app.closeSettings(), { size: 18, fill: '#d0662c' }, 1);
}

/** the volume step under a point on the slider */
export const volumeAt = (s: Rect, x: number): number => Math.round(Math.min(1, Math.max(0, (x - s.x - 12) / (s.w - 24))) * 10) * 10;
