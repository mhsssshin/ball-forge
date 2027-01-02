/** Horde Challenge from the chip to the stamp card: choice of preset, the running fight, records and rewards */
import { play, type Sound } from './audio/sfx';
import { HordeFx } from './render/hordeFx';
import { TEXT } from './render/strings';
import {
  beginRun, buyTech, buyUpgrade, createHorde, giveUp, goEndless, settleRun, stepHorde, type HordeRun, type Settled,
} from './sim/horde';
import { presetLoadout } from './sim/presets';
import { exportCode } from './sim/share';
import type { SaveData } from './sim/types';

/** seconds between the end of a run and its card */
const CARD_DELAY = 0.7;

export interface HordeHost {
  save: SaveData;
  persist(): void;
  now(): number;
  /** how many foes may be alive at once on this device */
  cap(): number;
  gameplay(on: boolean): void;
  happy(): void;
}

export class HordeMode {
  run: HordeRun | null = null;
  /** the preset chosen on the sheet */
  pick = 0;
  /** start as ENDLESS · 10,000; only offered once 1,000 has been cleared */
  endless = false;
  /** the stamp card, once it is up */
  card: Settled | null = null;
  private pending: Settled | null = null;
  private wait = 0;
  readonly fx = new HordeFx();
  /** load test: the ball cannot be hurt */
  invincible = false;
  /** load test: milliseconds of each sim tick; null outside a test */
  timings: number[] | null = null;

  constructor(private host: HordeHost) {}

  /** the preset sheet */
  open(): void {
    this.run = null;
    this.card = this.pending = null;
    this.pick = this.host.save.activePreset;
    this.endless = false;
    play('tap');
  }

  choose(i: number): void {
    if (!this.host.save.presets[i]) return;
    this.pick = i;
    play('tap');
  }

  toggleEndless(): void {
    this.endless = !this.endless && this.host.save.horde.cleared > 0;
    play('tap');
  }

  start(): void {
    const s = this.host.save;
    const i = s.presets[this.pick] ? this.pick : s.activePreset;
    this.pick = i;
    this.run = createHorde(presetLoadout(s, i), { presetId: s.presets[i].id, runIndex: s.horde.runs, cap: this.host.cap(), endless: this.endless, invincible: this.invincible });
    this.card = this.pending = null;
    this.fx.reset();
    beginRun(s);
    s.onboarded = true;
    this.host.persist();
    this.host.gameplay(true);
    play('launch');
    play('gate');
  }

  get fighting(): boolean { return this.run?.phase === 'run'; }

  /** one fixed tick */
  step(): void {
    const h = this.run;
    if (!h || h.phase !== 'run') return;
    const from = this.timings ? performance.now() : 0;
    stepHorde(h);
    this.consume(h);
    this.timings?.push(performance.now() - from);
    if ((h.phase as string) !== 'run') this.finish();
  }

  private consume(h: HordeRun): void {
    this.fx.consume(h);
    for (let i = 0; i < h.eventCount; i++) {
      const e = h.events[i];
      let s: Sound | null = null;
      if (e.type === 'coin') s = 'coin';
      else if (e.type === 'milestone') { s = 'wave'; play('gate'); }
      else if (e.type === 'boss') s = 'gate';
      else if (e.type === 'clear') s = 'fanfare';
      else if (e.type === 'tier') s = e.val >= 2 ? 'epic' : 'rare';
      else if (e.type === 'explode') s = 'boom';
      else if (e.type === 'pulse' || e.type === 'beam' || e.type === 'arc') s = 'zap';
      else if (e.type === 'shot') s = 'shot';
      else if (e.type === 'wall') s = 'wall';
      else if (e.type === 'kill') s = 'slash';
      else if (e.type === 'hurt') s = 'splat';
      if (s) play(s);
    }
  }

  private finish(): void {
    const h = this.run!;
    this.pending = settleRun(this.host.save, h, this.host.now());
    this.wait = CARD_DELAY;
    this.host.persist();
    this.host.gameplay(false);
    if (h.phase === 'clear') this.host.happy();
    else if (h.hp <= 0) play('lose');
  }

  update(dt: number): void {
    this.fx.update(dt);
    if (this.pending && (this.wait -= dt) <= 0) {
      this.card = this.pending;
      this.pending = null;
    }
  }

  upgrade(): void {
    const h = this.run;
    if (!h || !buyUpgrade(h)) return;
    // the events of the purchase are shown at once: the next tick clears them
    this.consume(h);
    h.eventCount = 0;
  }

  tech(): void {
    const h = this.run;
    if (!h || !buyTech(h)) return;
    this.consume(h);
    h.eventCount = 0;
    play('upgrade');
  }

  giveUp(): void {
    const h = this.run;
    if (!h || h.phase !== 'run') return;
    giveUp(h);
    this.finish();
    this.wait = 0;
    play('tap');
  }

  /** from the clear card on towards 10,000 */
  carryOn(): void {
    const h = this.run;
    if (!h || !goEndless(h)) return;
    this.card = null;
    this.host.gameplay(true);
    play('launch');
    play('gate');
  }

  retry(): void {
    this.start();
  }

  /** the preset this run was fought with, -1 when it is gone */
  presetIndex(): number {
    return this.host.save.presets.findIndex((p) => p.id === this.run?.presetId);
  }

  /** the BF1 code and one line about this run */
  shareText(): { code: string; record: string } {
    const h = this.run!;
    const p = this.host.save.presets[this.presetIndex()] ?? this.host.save.presets[this.host.save.activePreset];
    return { code: exportCode([p]), record: TEXT.shareRecord(h.kills.toLocaleString('en-US'), h.wave, p.name) };
  }

  /** the page is going away: a running fight still leaves its record (settling again later pays only what is new) */
  leavePage(): void {
    if (this.run?.phase === 'run') settleRun(this.host.save, this.run, this.host.now());
  }

  close(): void {
    const h = this.run;
    if (h?.phase === 'run') { giveUp(h); this.finish(); }
    this.run = null;
    this.card = this.pending = null;
  }
}
