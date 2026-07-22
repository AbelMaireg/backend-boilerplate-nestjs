import { LockTimeoutException } from '../interfaces/cache-store.interface.js';
import { MemoryCacheStore } from './memory-cache.driver.js';

describe('MemoryCacheStore', () => {
  let store: MemoryCacheStore;

  beforeEach(() => {
    store = new MemoryCacheStore('test:', { maxItems: 0 });
  });

  it('stores and retrieves values', async () => {
    await store.put('name', 'ada', null);
    expect(await store.get('name')).toBe('ada');
    expect(await store.get('missing')).toBeUndefined();
  });

  it('expires values after their ttl', async () => {
    vi.useFakeTimers();
    try {
      await store.put('temp', 'value', 1);
      expect(await store.get('temp')).toBe('value');
      vi.advanceTimersByTime(1500);
      expect(await store.get('temp')).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it('add only writes when the key is absent', async () => {
    expect(await store.add('k', 'first', null)).toBe(true);
    expect(await store.add('k', 'second', null)).toBe(false);
    expect(await store.get('k')).toBe('first');
  });

  it('increments and decrements counters', async () => {
    expect(await store.increment('hits')).toBe(1);
    expect(await store.increment('hits', 4)).toBe(5);
    expect(await store.decrement('hits', 2)).toBe(3);
  });

  it('forgets and flushes', async () => {
    await store.put('a', 1, null);
    await store.put('b', 2, null);
    await store.forget('a');
    expect(await store.get('a')).toBeUndefined();
    await store.flush();
    expect(await store.get('b')).toBeUndefined();
  });

  it('reports remaining ttl, or null when absent or forever', async () => {
    vi.useFakeTimers();
    try {
      await store.put('temp', 'value', 10);
      const remaining = await store.ttl('temp');
      expect(remaining).not.toBeNull();
      expect(remaining!).toBeLessThanOrEqual(10_000);
      expect(remaining!).toBeGreaterThan(9_000);

      await store.put('forever', 'value', null);
      expect(await store.ttl('forever')).toBeNull();

      expect(await store.ttl('missing')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('evicts oldest entries past maxItems', async () => {
    const bounded = new MemoryCacheStore('test:', { maxItems: 2 });
    await bounded.put('a', 1, null);
    await bounded.put('b', 2, null);
    await bounded.put('c', 3, null);
    expect(await bounded.get('a')).toBeUndefined();
    expect(await bounded.get('b')).toBe(2);
    expect(await bounded.get('c')).toBe(3);
  });

  describe('locks', () => {
    it('is exclusive and releasable', async () => {
      const lock = store.createLock('job');
      expect(await lock.acquire()).toBe(true);
      expect(await store.createLock('job').acquire()).toBe(false);
      expect(await lock.release()).toBe(true);
      expect(await store.createLock('job').acquire()).toBe(true);
    });

    it('runs a callback inside the lock and auto-releases', async () => {
      const lock = store.createLock('job');
      const result = await lock.get(() => 'done');
      expect(result).toBe('done');
      expect(await store.createLock('job').acquire()).toBe(true);
    });

    it('restores a lock by owner token in another process', async () => {
      const lock = store.createLock('job', 60);
      await lock.acquire();
      const restored = store.restoreLock('job', lock.owner());
      expect(await restored.release()).toBe(true);
      expect(await store.createLock('job').acquire()).toBe(true);
    });

    it('block() throws when the lock cannot be acquired in time', async () => {
      const held = store.createLock('job', 60);
      await held.acquire();
      await expect(store.createLock('job').block(0.2)).rejects.toBeInstanceOf(
        LockTimeoutException,
      );
    });
  });
});
