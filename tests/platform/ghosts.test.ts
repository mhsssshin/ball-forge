import { afterEach, describe, expect, it, vi } from 'vitest';
import { SEED_GHOSTS } from '../../src/game/sim/ghost';
import { computeOffline, defaultSave } from '../../src/game/sim/meta';
import { DEBOUNCE_MS, GHOST_KEY, TIMEOUT_MS, createGhostService, ghostRow, type GhostEnv } from '../../src/platform/ghosts';

const T0 = 1_800_000_000_000;
const ID = '11111111-2222-4333-8444-555555555555';

const memory = () => {
  const data = new Map<string, string>();
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } };
};
const reply = (status: number, body: unknown = []) => ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;
const onboarded = () => ({ ...defaultSave(T0), onboarded: true });
const service = (fetch: GhostEnv['fetch'], storage: GhostEnv['storage'] = memory()) => createGhostService({ remote: true, fetch, storage, uuid: () => ID, random: () => 0.5 });

afterEach(() => vi.useRealTimers());

describe('profile', () => {
  it('creates an id and a nickname, saves the build locally and keeps both', () => {
    const storage = memory();
    const a = service(async () => reply(404), storage);
    a.sync(defaultSave(T0));
    const saved = JSON.parse(storage.data.get(GHOST_KEY)!);
    expect(saved.playerId).toBe(ID);
    expect(saved.nickname).toMatch(/^[A-Za-z]+\d{2}$/);
    expect(saved.snapshot.build_json).toMatchObject({ base: 'heavy', weapon1: 'blade', weapon2: 'spike', aura: 'shield' });
    expect(a.rename('  대장장이  ')).toBe(true);
    expect(a.rename(' ')).toBe(false);
    expect(createGhostService({ remote: true, fetch: async () => reply(404), storage }).nickname).toBe('대장장이');
    expect(createGhostService({ remote: true, fetch: async () => reply(404), storage }).playerId).toBe(ID);
  });
  it('publishes levels and ranking', () => {
    const s = onboarded();
    s.levels.blade = 3;
    s.pvp = { rating: 1200, wins: 5, losses: 1, tier: 'silver' };
    expect(ghostRow(ID, 'n', s)).toMatchObject({ player_id: ID, rating: 1200, wins: 5, tier: 'silver', build_json: { levels: { weapon1: 3 } } });
  });
  it('survives storage that throws', () => {
    const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('quota'); } };
    const g = service(async () => reply(200), broken);
    expect(() => g.sync(onboarded())).not.toThrow();
    expect(g.pool()).toHaveLength(SEED_GHOSTS.length);
  });
});

describe('fallback', () => {
  it.each([
    ['missing table', async () => reply(404)],
    ['unauthorised', async () => reply(401)],
    ['network error', async () => { throw new TypeError('Failed to fetch'); }],
    ['bad body', async () => reply(200, { message: 'html' })],
  ])('%s: built-in pool, one request only, no logging', async (_, respond) => {
    vi.useFakeTimers();
    const spy = vi.fn(respond);
    const error = vi.spyOn(console, 'error'), warn = vi.spyOn(console, 'warn');
    const g = service(spy);
    expect(await g.refresh()).toBe(false);
    for (let i = 0; i < 5; i++) { g.sync(onboarded()); await vi.advanceTimersByTimeAsync(DEBOUNCE_MS); await g.refresh(); await g.flush(); }
    expect(g.status).toBe('offline');
    expect(spy).toHaveBeenCalledTimes(1);
    expect(g.pool()).toHaveLength(SEED_GHOSTS.length);
    expect(error).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });
  it('gives up after 2.5 s even if the request never settles', async () => {
    vi.useFakeTimers();
    let signal: AbortSignal | undefined;
    const g = service((_, init) => { signal = init.signal ?? undefined; return new Promise<Response>(() => {}); });
    const done = g.refresh();
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS - 1);
    expect(g.status).toBe('unknown');
    await vi.advanceTimersByTimeAsync(1);
    expect(await done).toBe(false);
    expect(signal?.aborted).toBe(true);
  });
  it('the offline defence is the same with a dead server', async () => {
    const g = service(async () => reply(404));
    await g.refresh();
    expect(computeOffline(onboarded(), T0 + 3_600_000, g.pool())).toEqual(computeOffline(onboarded(), T0 + 3_600_000));
  });
});

const row = { player_id: 'other', nickname: 'RealPlayer', build_json: { base: 'iron', weapon1: 'axe' }, rating: 1010, wins: 2, losses: 1, tier: 'bronze' };

describe('remote off (the default)', () => {
  it('never calls fetch and plays against the 30 built-in ghosts', async () => {
    vi.useFakeTimers();
    const storage = memory();
    const spy = vi.fn(async () => reply(200, []));
    const g = createGhostService({ storage, fetch: spy, uuid: () => ID, random: () => 0.5 });
    expect(g.status).toBe('offline');
    expect(await g.refresh()).toBe(false);
    for (let i = 0; i < 3; i++) { g.sync(onboarded()); await vi.advanceTimersByTimeAsync(DEBOUNCE_MS * 2); }
    expect(g.rename('Smith')).toBe(true);
    expect(await g.flush()).toBe(false);
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS * 2);
    expect(spy).not.toHaveBeenCalled();
    expect(g.status).toBe('offline');
    expect(g.pool()).toHaveLength(30);
    expect(JSON.parse(storage.data.get(GHOST_KEY)!)).toMatchObject({ nickname: 'Smith', snapshot: { build_json: { weapon1: 'blade' } } });
    expect(computeOffline(onboarded(), T0 + 3_600_000, g.pool())).toEqual(computeOffline(onboarded(), T0 + 3_600_000));
  });
  it('ignores ghosts downloaded by an earlier online session', async () => {
    const storage = memory();
    await service(async () => reply(200, [row]), storage).refresh();
    expect(createGhostService({ storage }).pool()).toHaveLength(30);
  });
});

describe('online', () => {

  it('adds other players to the pool and caches them', async () => {
    const storage = memory();
    const g = service(async () => reply(200, [row, { junk: true }]), storage);
    expect(await g.refresh()).toBe(true);
    expect(g.pool()).toHaveLength(SEED_GHOSTS.length + 1);
    expect(service(async () => reply(404), storage).pool()[0].nickname).toBe('RealPlayer');
  });
  it('upserts once after the changes settle and skips an unchanged build', async () => {
    vi.useFakeTimers();
    const calls: [string, RequestInit][] = [];
    const g = service(async (url, init) => { calls.push([url, init]); return reply(init.method === 'POST' ? 201 : 200, []); });
    const s = onboarded();
    g.sync(s);
    s.weapon1 = 'turret';
    g.sync(s);
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
    const posts = () => calls.filter(([, i]) => i.method === 'POST');
    expect(posts()).toHaveLength(1);
    expect(posts()[0][0]).toContain('on_conflict=player_id');
    expect((posts()[0][1].headers as Record<string, string>).Prefer).toContain('merge-duplicates');
    expect(JSON.parse(posts()[0][1].body as string).build_json.weapon1).toBe('turret');
    g.sync(s);
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
    expect(posts()).toHaveLength(1);
  });
  it('publishes nothing before the first fight', async () => {
    vi.useFakeTimers();
    const spy = vi.fn(async () => reply(200, []));
    const g = service(spy);
    g.sync(defaultSave(T0));
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS * 2);
    expect(spy).not.toHaveBeenCalled();
  });
});
