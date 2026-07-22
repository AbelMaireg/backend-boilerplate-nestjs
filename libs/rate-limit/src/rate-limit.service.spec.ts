import type { LoggerService } from 'logger/logger';
import { CacheRepository, CacheService, MemoryCacheStore } from 'cache/cache';
import type { RateLimitModuleOptions } from './rate-limit-module-options.interface.js';
import { RateLimiterService } from './rate-limit.service.js';

function makeService(options: Partial<RateLimitModuleOptions> = {}) {
  const logger = {
    addContext: vi.fn(),
    debug: vi.fn(),
  } as unknown as LoggerService;

  const memory = new CacheRepository(
    new MemoryCacheStore('test:', { maxItems: 0 }),
    logger,
    { storeName: 'memory', logHits: false },
  );
  const registry = new Map([['memory', memory]]);
  const cache = new CacheService(registry, {
    default: 'memory',
    prefix: 'test:',
    logHits: false,
    memory: { maxItems: 0 },
  });

  const rateLimitOptions: RateLimitModuleOptions = {
    driver: 'memory',
    prefix: 'rl:',
    points: 3,
    duration: 60,
    ...options,
  };

  return new RateLimiterService(cache, rateLimitOptions);
}

describe('RateLimiterService', () => {
  it('allows requests up to the limit then blocks', async () => {
    const service = makeService({ points: 2, duration: 60 });

    const first = await service.consume('client-a');
    expect(first.allowed).toBe(true);
    expect(first.remaining).toBe(1);

    const second = await service.consume('client-a');
    expect(second.allowed).toBe(true);
    expect(second.remaining).toBe(0);

    const third = await service.consume('client-a');
    expect(third.allowed).toBe(false);
    expect(third.remaining).toBe(0);
  });

  it('resets the window after duration elapses', async () => {
    vi.useFakeTimers();
    try {
      const service = makeService({ points: 1, duration: 1 });
      expect((await service.consume('client-b')).allowed).toBe(true);
      expect((await service.consume('client-b')).allowed).toBe(false);

      vi.advanceTimersByTime(1500);

      expect((await service.consume('client-b')).allowed).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('tracks independent keys separately', async () => {
    const service = makeService({ points: 1, duration: 60 });
    expect((await service.consume('client-c')).allowed).toBe(true);
    expect((await service.consume('client-d')).allowed).toBe(true);
    expect((await service.consume('client-c')).allowed).toBe(false);
  });

  it('reset clears an active window', async () => {
    const service = makeService({ points: 1, duration: 60 });
    expect((await service.consume('client-e')).allowed).toBe(true);
    expect((await service.consume('client-e')).allowed).toBe(false);

    await service.reset('client-e');

    expect((await service.consume('client-e')).allowed).toBe(true);
  });

  it('reports msBeforeNext close to the configured duration', async () => {
    const service = makeService({ points: 5, duration: 30 });
    const result = await service.consume('client-f');
    expect(result.msBeforeNext).toBeLessThanOrEqual(30_000);
    expect(result.msBeforeNext).toBeGreaterThan(29_000);
  });

  it('throws a ConfigurationError at init when the driver is unavailable', () => {
    const service = makeService({ driver: 'redis' });
    expect(() => service.onModuleInit()).toThrow(/not available/);
  });
});
