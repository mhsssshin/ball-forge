/** save order: localStorage, its backup, the CrazyGames copy, a new save */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SAVE_KEY } from '../../src/config';
import { sanitizeSave } from '../../src/game/sim/meta';
import { openData, platform, type CloudData, type SdkData } from '../../src/platform/crazygames';
import { BACKUP_KEY, createSaveStore } from '../../src/platform/storage';

const NOW = 1_800_000_000_000;
const withCoins = (coins: number) => sanitizeSave({ v: 2, coins, seed: 7, lastSeen: NOW - 1000 }, NOW);
const json = (coins: number): string => JSON.stringify(withCoins(coins));

function memory(init: Record<string, string> = {}) {
  const map = new Map(Object.entries(init));
  return {
    map,
    getItem: vi.fn((k: string) => map.get(k) ?? null),
    setItem: vi.fn((k: string, v: string) => void map.set(k, v)),
    removeItem: vi.fn((k: string) => void map.delete(k)),
    clear: vi.fn(() => map.clear()),
  };
}

function cloudOf(data: SdkData): CloudData {
  const cloud = openData({ data });
  expect(cloud.dataAvailable).toBe(true);
  return cloud;
}

const fail = (): never => { throw new Error('blocked'); };

afterEach(() => vi.unstubAllGlobals());

describe('save store', () => {
  it('uses localStorage first and does not read the SDK copy', () => {
    const data = memory({ [SAVE_KEY]: json(999) });
    const cloud = cloudOf(data);
    data.getItem.mockClear();
    const store = createSaveStore({ local: memory({ [SAVE_KEY]: json(50) }), cloud });
    expect(store.loadSave(NOW)).toEqual(withCoins(50));
    expect(store.hasLocalSave()).toBe(true);
    expect(data.getItem).not.toHaveBeenCalled();
  });

  it('recovers from the SDK copy when localStorage is empty, and the next write settles it locally', () => {
    const local = memory();
    const store = createSaveStore({ local, cloud: cloudOf(memory({ [SAVE_KEY]: json(70) })) });
    expect(store.hasLocalSave()).toBe(false);
    const save = store.loadSave(NOW);
    expect(save).toEqual(withCoins(70));
    store.writeSave(save);
    expect(local.map.get(SAVE_KEY)).toBe(json(70));
    expect(local.map.has(BACKUP_KEY)).toBe(false);
  });

  it('starts a new save when there is nothing anywhere', () => {
    const store = createSaveStore({ local: memory(), cloud: cloudOf(memory()) });
    expect(store.loadSave(NOW)).toEqual(sanitizeSave(null, NOW));
    expect(store.recoverSave(NOW)).toBeNull();
  });

  it.each(['{"v":2,"coi', 'null', '5'])('recovers from the SDK copy when localStorage holds %s', (broken) => {
    const local = memory({ [SAVE_KEY]: broken, [BACKUP_KEY]: broken });
    const store = createSaveStore({ local, cloud: cloudOf(memory({ [SAVE_KEY]: json(80) })) });
    expect(store.hasLocalSave()).toBe(false);
    expect(store.loadSave(NOW).coins).toBe(80);
  });

  it('starts a new save when the SDK copy is broken too', () => {
    const store = createSaveStore({ local: memory(), cloud: cloudOf(memory({ [SAVE_KEY]: '{oops' })) });
    expect(store.loadSave(NOW)).toEqual(sanitizeSave(null, NOW));
  });

  it('survives an SDK that starts throwing after the probe', () => {
    const data = memory();
    const wrapped = cloudOf(data);
    data.getItem.mockImplementation(fail);
    data.setItem.mockImplementation(fail);
    expect(wrapped.dataGet('x')).toBeNull();
    expect(wrapped.dataSet('x', '1')).toBe(false);
    // also when the wrapper itself would throw
    for (const cloud of [wrapped, { dataAvailable: true, dataGet: fail, dataSet: fail }]) {
      const local = memory();
      const store = createSaveStore({ local, cloud });
      expect(store.loadSave(NOW)).toEqual(sanitizeSave(null, NOW));
      store.writeSave(withCoins(5));
      expect(local.map.get(SAVE_KEY)).toBe(json(5));
    }
  });

  it('still writes the SDK copy when localStorage is blocked', () => {
    const data = memory();
    const store = createSaveStore({ local: { getItem: fail, setItem: fail }, cloud: cloudOf(data) });
    store.writeSave(withCoins(6));
    expect(data.map.get(SAVE_KEY)).toBe(json(6));
    expect(store.loadSave(NOW).coins).toBe(6);
  });

  it('keeps the previous value as the backup and prefers it to the SDK copy', () => {
    const local = memory();
    const data = memory();
    const store = createSaveStore({ local, cloud: cloudOf(data) });
    store.writeSave(withCoins(1));
    expect(local.map.has(BACKUP_KEY)).toBe(false);
    store.writeSave(withCoins(2));
    expect(local.map.get(BACKUP_KEY)).toBe(json(1));
    expect(data.map.get(SAVE_KEY)).toBe(json(2));
    expect(data.map.has(BACKUP_KEY)).toBe(false);
    local.map.set(SAVE_KEY, '{broken');
    expect(store.loadSave(NOW).coins).toBe(1);
  });
});

describe('without the SDK', () => {
  it('only touches localStorage, in the same order as before', () => {
    const cloud = { dataAvailable: false, dataGet: vi.fn(() => null), dataSet: vi.fn(() => false) };
    const local = memory({ [SAVE_KEY]: json(3) });
    const store = createSaveStore({ local, cloud });
    expect(store.loadSave(NOW).coins).toBe(3);
    expect(local.getItem.mock.calls).toEqual([[SAVE_KEY]]);
    store.writeSave(withCoins(4));
    expect(local.setItem.mock.calls).toEqual([[BACKUP_KEY, json(3)], [SAVE_KEY, json(4)]]);
    expect(createSaveStore({ local: memory(), cloud }).loadSave(NOW)).toEqual(sanitizeSave(null, NOW));
    expect(cloud.dataGet).not.toHaveBeenCalled();
    expect(cloud.dataSet).not.toHaveBeenCalled();
  });

  it.each(['localhost', 'mhsssshin.github.io', 'notcrazygames.com'])('loads no script on %s', async (hostname) => {
    const createElement = vi.fn(fail);
    vi.stubGlobal('location', { hostname });
    vi.stubGlobal('document', { createElement });
    await platform.init();
    expect(createElement).not.toHaveBeenCalled();
    expect(platform.dataAvailable).toBe(false);
    expect(platform.dataGet(SAVE_KEY)).toBeNull();
    expect(platform.dataSet(SAVE_KEY, '{}')).toBe(false);
  });
});

describe('Data probe', () => {
  it('leaves nothing behind', () => {
    const data = memory();
    cloudOf(data);
    expect(data.map.size).toBe(0);
  });

  it.each<[string, { data?: SdkData }]>([
    ['missing', {}],
    ['a throwing getter', { get data(): SdkData { return fail(); } }],
    ['a throwing setItem', { data: { ...memory(), setItem: fail } }],
    ['a setItem that drops the value', { data: { ...memory(), setItem: () => {} } }],
  ])('turns Data off: %s', (_, source) => {
    const cloud = openData(source);
    expect(cloud.dataAvailable).toBe(false);
    expect(cloud.dataGet(SAVE_KEY)).toBeNull();
    expect(cloud.dataSet(SAVE_KEY, '{}')).toBe(false);
  });
});
