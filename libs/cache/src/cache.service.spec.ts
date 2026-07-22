import type { LoggerService } from 'logger/logger';
import type { CacheModuleOptions } from './cache-module-options.interface.js';
import { CacheService } from './cache.service.js';
import { MemoryCacheStore } from './drivers/memory-cache.driver.js';
import { CacheRepository } from './repositories/cache.repository.js';

function makeService(logHits = false) {
  const logger = {
    addContext: vi.fn(),
    debug: vi.fn(),
  } as unknown as LoggerService;

  const memory = new CacheRepository(
    new MemoryCacheStore('test:', { maxItems: 0 }),
    logger,
    { storeName: 'memory', logHits },
  );
  const registry = new Map([['memory', memory]]);
  const options: CacheModuleOptions = {
    default: 'memory',
    prefix: 'test:',
    logHits,
    memory: { maxItems: 0 },
  };
  const service = new CacheService(registry, options);
  return { service, logger };
}

describe('CacheService', () => {
  it('stores and retrieves through the default store', async () => {
    const { service } = makeService();
    await service.put('name', 'ada');
    expect(await service.get('name')).toBe('ada');
  });

  it('returns defaults (value and closure) on a miss', async () => {
    const { service } = makeService();
    expect(await service.get('missing', 'fallback')).toBe('fallback');
    expect(await service.get('missing', () => 'lazy')).toBe('lazy');
  });

  it('remember computes once then serves from cache', async () => {
    const { service } = makeService();
    const compute = vi.fn(() => 'computed');
    expect(await service.remember('k', 60, compute)).toBe('computed');
    expect(await service.remember('k', 60, compute)).toBe('computed');
    expect(compute).toHaveBeenCalledTimes(1);
  });

  it('pull returns then removes the value', async () => {
    const { service } = makeService();
    await service.put('once', 'value');
    expect(await service.pull('once')).toBe('value');
    expect(await service.get('once')).toBeUndefined();
  });

  it('add writes only when absent', async () => {
    const { service } = makeService();
    expect(await service.add('k', 1)).toBe(true);
    expect(await service.add('k', 2)).toBe(false);
  });

  it('reports remaining ttl through the default store', async () => {
    const { service } = makeService();
    await service.put('k', 'v', 10);
    const remaining = await service.ttl('k');
    expect(remaining).not.toBeNull();
    expect(remaining!).toBeLessThanOrEqual(10_000);
    expect(await service.ttl('missing')).toBeNull();
  });

  it('throws for an unconfigured store', () => {
    const { service } = makeService();
    expect(() => service.store('redis')).toThrow(/not configured/);
  });

  it('records hits on the wide event when logHits is enabled', async () => {
    const { service, logger } = makeService(true);
    await service.put('name', 'ada');
    await service.get('name');
    expect(logger.addContext).toHaveBeenCalledWith(
      expect.objectContaining({ cache_key: 'name', cache_hit: true }),
    );
  });

  describe('tags', () => {
    it('scopes reads to the tag set and flushes by tag', async () => {
      const { service } = makeService();
      await service.tags(['people']).put('john', { name: 'John' });
      expect(await service.tags(['people']).get('john')).toEqual({
        name: 'John',
      });
      // untagged reads do not see tagged entries
      expect(await service.get('john')).toBeUndefined();

      await service.tags(['people']).flush();
      expect(await service.tags(['people']).get('john')).toBeUndefined();
    });
  });

  describe('locks', () => {
    it('serialises a critical section', async () => {
      const { service } = makeService();
      const lock = service.lock('report', 60);
      const ran = await lock.get(() => 'ok');
      expect(ran).toBe('ok');
    });
  });

  it('closes stores on shutdown', async () => {
    const close = vi.fn().mockResolvedValue(undefined);
    const store = new MemoryCacheStore('test:', { maxItems: 0 });
    (store as unknown as { close: () => Promise<void> }).close = close;
    const logger = {
      addContext: vi.fn(),
      debug: vi.fn(),
    } as unknown as LoggerService;
    const registry = new Map([
      [
        'memory',
        new CacheRepository(store, logger, {
          storeName: 'memory',
          logHits: false,
        }),
      ],
    ]);
    const service = new CacheService(registry, {
      default: 'memory',
      prefix: 'test:',
      logHits: false,
    });
    await service.onModuleDestroy();
    expect(close).toHaveBeenCalledTimes(1);
  });
});
