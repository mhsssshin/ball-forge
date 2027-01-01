/// <reference types="vite/client" />
export const GAME_ID= 'ball-forge';
export const SAVE_KEY = 'ball_forge_save_v1';
export const TEST_HOOK = '__bf';

/**
 * `?test=1&manual=1`: the game stands still until `__bf.stepExact(n)` moves it by exactly n ticks. It records the
 * store videos (scripts/record_store.mjs). Without both parameters nothing changes.
 */
export const MANUAL: boolean =
  typeof location !== 'undefined' && /[?&]test=1(&|$)/.test(location.search) && /[?&]manual=1(&|$)/.test(location.search);

export const TICK_HZ = 60;
export const DT = 1 / TICK_HZ;

/**
 * Online ghosts (Supabase). Off by default: the table is not set up yet, and a request for it would put a
 * 404 in the console on every load. On with `VITE_GHOSTS_REMOTE=1` at build time or `?ghostsRemote=1` in the URL.
 */
export const GHOSTS_REMOTE: boolean =
  import.meta.env.VITE_GHOSTS_REMOTE === '1'
  || (typeof location !== 'undefined' && /[?&]ghostsRemote=1(&|$)/.test(location.search));
