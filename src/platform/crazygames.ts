/**
 * CrazyGames HTML5 SDK v3 wrapper. The SDK script is only loaded on CrazyGames hosts; everywhere else a
 * local stub runs: every call is a no-op and ads report "unavailable" (no rewards are given for free).
 */
interface AdCallbacks { adStarted?: () => void; adFinished?: () => void; adError?: (e: unknown) => void }
/** Data module: a synchronous key/value store that CrazyGames syncs to the player's account */
export interface SdkData { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void; clear(): void }
interface Sdk {
  init(): Promise<void>;
  data?: SdkData;
  game: { loadingStart(): void; loadingStop(): void; gameplayStart(): void; gameplayStop(): void; happytime(): void };
  ad: { requestAd(type: 'rewarded' | 'midgame', cb: AdCallbacks): void };
}
declare global { interface Window { CrazyGames?: { SDK: Sdk } } }

const onCrazyGames = (): boolean => /(^|\.)crazygames\.[a-z.]+$|(^|\.)1001juegos\.com$/.test(location.hostname);

let sdk: Sdk | null = null;
const started = Date.now();
let lastMidgame = 0;

const safe = (f: () => void): void => { try { f(); } catch { /* SDK errors never break the game */ } };

export interface CloudData {
  readonly dataAvailable: boolean;
  dataGet(key: string): string | null;
  dataSet(key: string, value: string): boolean;
}

const NO_DATA: CloudData = { dataAvailable: false, dataGet: () => null, dataSet: () => false };
const PROBE_KEY = 'ball_forge_probe';

/** Data is used only after a value has made the round trip: the module can be missing, switched off or throw */
export function openData(source: { data?: SdkData }): CloudData {
  try {
    const data = source.data;
    if (!data) return NO_DATA;
    data.setItem(PROBE_KEY, '1');
    if (data.getItem(PROBE_KEY) !== '1') return NO_DATA;
    safe(() => data.removeItem(PROBE_KEY));
    return {
      dataAvailable: true,
      dataGet(key) { try { return data.getItem(key) ?? null; } catch { return null; } },
      dataSet(key, value) { try { data.setItem(key, value); return true; } catch { return false; } },
    };
  } catch { return NO_DATA; }
}

let cloud = NO_DATA;

export const platform = {
  get adsAvailable(): boolean { return sdk !== null; },
  /** false everywhere but on CrazyGames with a working Data module; the two calls below are then no-ops */
  get dataAvailable(): boolean { return cloud.dataAvailable; },
  dataGet(key: string): string | null { return cloud.dataGet(key); },
  dataSet(key: string, value: string): boolean { return cloud.dataSet(key, value); },
  async init(): Promise<void> {
    if (!onCrazyGames()) return;
    try {
      await new Promise<void>((ok, fail) => {
        const el = document.createElement('script');
        el.src = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';
        el.onload = () => ok();
        el.onerror = () => fail(new Error('sdk'));
        document.head.appendChild(el);
        setTimeout(() => fail(new Error('sdk timeout')), 4000);
      });
      const s = window.CrazyGames?.SDK;
      if (s) { await s.init(); sdk = s; cloud = openData(s); }
    } catch { sdk = null; }
  },
  loadingStart(): void { safe(() => sdk?.game.loadingStart()); },
  loadingStop(): void { safe(() => sdk?.game.loadingStop()); },
  gameplayStart(): void { safe(() => sdk?.game.gameplayStart()); },
  gameplayStop(): void { safe(() => sdk?.game.gameplayStop()); },
  happytime(): void { safe(() => sdk?.game.happytime()); },
  /** resolves true only when a rewarded ad finished */
  rewarded(onStart: () => void): Promise<boolean> {
    return new Promise((done) => {
      if (!sdk) return done(false);
      try { sdk.ad.requestAd('rewarded', { adStarted: onStart, adFinished: () => done(true), adError: () => done(false) }); }
      catch { done(false); }
    });
  },
  /** match boundaries only: none in the first 5 minutes, then at least 180 s apart */
  midgame(onStart: () => void): Promise<void> {
    return new Promise((done) => {
      const now = Date.now();
      if (!sdk || now - started < 300_000 || now - lastMidgame < 180_000) return done();
      lastMidgame = now;
      try { sdk.ad.requestAd('midgame', { adStarted: onStart, adFinished: () => done(), adError: () => done() }); }
      catch { done(); }
    });
  },
};
