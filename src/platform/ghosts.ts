/**
 * Ghost profile and pool. localStorage is always written; Supabase (plain REST, no SDK) is best effort.
 * The first failed request of a session (blocked, offline, timeout, 401, missing table) turns the network
 * off until the next load, so the game never waits on it and the console is not flooded.
 * Without `remote` (the default, see GHOSTS_REMOTE) no request is ever made.
 * Ghosts built into the game keep matchmaking and the offline defence working without any server.
 */
import { GHOSTS_REMOTE } from '../config';
import { cleanNickname, mergePool, sanitizeGhost, type Ghost, type GhostBuild } from '../game/sim/ghost';
import { presetParts } from '../game/sim/presets';
import type { PartId, SaveData } from '../game/sim/types';

export const SUPABASE_URL = 'https://waevdbksckdgdnazmtkl.supabase.co';
/** publishable key: meant to ship in the client, access is limited by row level security */
export const SUPABASE_KEY = 'sb_publishable_B2SaieIHhmnwywknUGgorA_pkfm-Fwh';
export const GHOST_KEY = 'ball_forge_ghost_v1';
export const TIMEOUT_MS = 2500;
export const DEBOUNCE_MS = 1500;
const ENDPOINT = `${SUPABASE_URL}/rest/v1/ball_forge_ghosts`;
const POOL_LIMIT = 60;

export type NetStatus = 'unknown' | 'online' | 'offline';

export interface GhostEnv {
  /** use the server at all; defaults to GHOSTS_REMOTE */
  remote?: boolean;
  fetch?: (url: string, init: RequestInit) => Promise<Response>;
  storage?: Pick<Storage, 'getItem' | 'setItem'>;
  random?: () => number;
  uuid?: () => string;
}

const browserStorage: Pick<Storage, 'getItem' | 'setItem'> = {
  getItem: (k) => localStorage.getItem(k),
  setItem: (k, v) => localStorage.setItem(k, v),
};

const NAME_A = ['Iron', 'Rusty', 'Copper', 'Ember', 'Frost', 'Steel', 'Spark', 'Molten', 'Lucky', 'Turbo'];
const NAME_B = ['Forge', 'Anvil', 'Hammer', 'Rivet', 'Orb', 'Blade', 'Kiln', 'Comet', 'Badger', 'Otter'];

export const randomNickname = (random: () => number = Math.random): string =>
  `${NAME_A[Math.floor(random() * NAME_A.length)]}${NAME_B[Math.floor(random() * NAME_B.length)]}${10 + Math.floor(random() * 90)}`;

function makeUuid(random: () => number): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(random() * 16).toString(16));
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The row this player publishes: the lineup of presets with their part levels, and the ranking.
 * The first build is also written flat, so that clients from before lineups still read the row.
 */
export function ghostRow(playerId: string, nickname: string, s: SaveData) {
  const lv = (id: PartId | null): number => (id && s.levels[id]) || 1;
  const lineup: GhostBuild[] = s.lineup.map((i) => {
    const p = presetParts(s, i);
    return { ...p, levels: { base: lv(p.base), weapon1: lv(p.weapon1), weapon2: lv(p.weapon2), aura: lv(p.aura), wall: lv(p.wall) } };
  });
  return { player_id: playerId, nickname, build_json: { ...lineup[0], lineup }, rating: s.pvp.rating, wins: s.pvp.wins, losses: s.pvp.losses, tier: s.pvp.tier };
}

export function createGhostService(env: GhostEnv = {}) {
  const remote = env.remote ?? GHOSTS_REMOTE;
  const storage = env.storage ?? browserStorage;
  const random = env.random ?? Math.random;
  const send = env.fetch ?? ((url: string, init: RequestInit) => fetch(url, init));

  let stored: Record<string, unknown> = {};
  try {
    const raw = storage.getItem(GHOST_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === 'object') stored = parsed as Record<string, unknown>;
  } catch { /* blocked or broken storage */ }

  const playerId = typeof stored.playerId === 'string' && UUID.test(stored.playerId) ? stored.playerId : (env.uuid?.() ?? makeUuid(random));
  let nickname = cleanNickname(stored.nickname) ?? randomNickname(random);
  let online: Ghost[] = (remote && Array.isArray(stored.pool) ? stored.pool : []).map(sanitizeGhost).filter((g): g is Ghost => !!g);
  let snapshot: ReturnType<typeof ghostRow> | null = null;
  // 'offline' is final for a session: starting there keeps refresh, flush and sync off the network
  let status: NetStatus = remote ? 'unknown' : 'offline';
  let probe: Promise<boolean> | null = null;
  let sent = '';
  let timer: ReturnType<typeof setTimeout> | undefined;
  let last: SaveData | null = null;

  const toRows = (list: Ghost[]) => list.map((g) => ({ player_id: g.playerId, nickname: g.nickname, build_json: g.lineup ? { ...g.build, lineup: g.lineup } : g.build, rating: g.rating, wins: g.wins, losses: g.losses, tier: g.tier }));
  const store = (): void => {
    try { storage.setItem(GHOST_KEY, JSON.stringify({ playerId, nickname, snapshot, pool: toRows(online) })); }
    catch { /* private mode or quota */ }
  };

  /** one request with a hard time limit; throws on anything but a 2xx answer */
  async function request(url: string, init: RequestInit, read: boolean): Promise<unknown> {
    const abort = typeof AbortController === 'function' ? new AbortController() : null;
    let limit: ReturnType<typeof setTimeout> | undefined;
    try {
      const work = (async () => {
        const res = await send(url, { ...init, signal: abort?.signal });
        if (!res.ok) throw new Error(`http ${res.status}`);
        return read ? res.json() : null;
      })();
      const late = new Promise<never>((_, fail) => { limit = setTimeout(() => { abort?.abort(); fail(new Error('timeout')); }, TIMEOUT_MS); });
      return await Promise.race([work, late]);
    } finally {
      clearTimeout(limit);
    }
  }

  /** downloads other players' ghosts; false means the built-in pool is used */
  function refresh(): Promise<boolean> {
    if (status === 'offline') return Promise.resolve(false);
    probe ??= (async () => {
      try {
        const query = `?select=player_id,nickname,build_json,rating,wins,losses,tier&player_id=neq.${playerId}&order=updated_at.desc&limit=${POOL_LIMIT}`;
        const rows = await request(ENDPOINT + query, { headers: { apikey: SUPABASE_KEY } }, true);
        if (!Array.isArray(rows)) throw new Error('shape');
        online = rows.slice(0, POOL_LIMIT).map(sanitizeGhost).filter((g): g is Ghost => !!g);
        status = 'online';
        store();
        return true;
      } catch {
        status = 'offline';
        return false;
      } finally {
        probe = null;
      }
    })();
    return probe;
  }

  /** uploads the latest snapshot now, after a successful probe */
  async function flush(): Promise<boolean> {
    clearTimeout(timer);
    if (status === 'unknown') await refresh();
    if (status !== 'online' || !snapshot) return false;
    const body = JSON.stringify(snapshot);
    if (body === sent) return true;
    try {
      await request(`${ENDPOINT}?on_conflict=player_id`, {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
        body,
      }, false);
      sent = body;
      return true;
    } catch {
      status = 'offline';
      return false;
    }
  }

  /** called with every save: stores locally at once, uploads once the changes settle */
  function sync(s: SaveData): void {
    last = s;
    snapshot = ghostRow(playerId, nickname, s);
    store();
    // nothing is published before the player has pressed FIGHT once
    if (!s.onboarded || status === 'offline' || JSON.stringify(snapshot) === sent) return;
    clearTimeout(timer);
    timer = setTimeout(() => void flush(), DEBOUNCE_MS);
  }

  function rename(value: string): boolean {
    const clean = cleanNickname(value);
    if (!clean) return false;
    nickname = clean;
    if (last) sync(last); else store();
    return true;
  }

  return {
    get playerId(): string { return playerId; },
    get nickname(): string { return nickname; },
    get status(): NetStatus { return status; },
    pool: (): Ghost[] => mergePool(online, playerId),
    refresh,
    flush,
    sync,
    rename,
    reroll: (): boolean => rename(randomNickname(random)),
  };
}

export type GhostService = ReturnType<typeof createGhostService>;
