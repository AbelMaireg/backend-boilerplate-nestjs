import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { CacheService } from 'cache/cache';
import { ConfigurationError } from 'common/common';
import type { RateLimitConsumeResult } from './interfaces/rate-limit-result.interface.js';
import type { RateLimitModuleOptions } from './rate-limit-module-options.interface.js';
import { RATE_LIMIT_MODULE_OPTIONS } from './rate-limit.tokens.js';

/**
 * Fixed-window request counter built on top of CacheService's atomic add/increment, so
 * libs/rate-limit needs no drivers or Redis connection of its own.
 */
@Injectable()
export class RateLimiterService implements OnModuleInit {
  constructor(
    private readonly cache: CacheService,
    @Inject(RATE_LIMIT_MODULE_OPTIONS)
    private readonly options: RateLimitModuleOptions,
  ) {}

  onModuleInit(): void {
    try {
      this.cache.store(this.options.driver);
    } catch (err) {
      throw new ConfigurationError(
        `Rate-limit driver [${this.options.driver}] is not available: ${(err as Error).message}`,
      );
    }
  }

  async consume(
    key: string,
    limit: number = this.options.points,
    durationSeconds: number = this.options.duration,
  ): Promise<RateLimitConsumeResult> {
    const store = this.cache.store(this.options.driver);
    const namespacedKey = this.options.prefix + key;

    const started = await store.add(namespacedKey, 1, durationSeconds);
    const count = started ? 1 : await store.increment(namespacedKey);
    const msBeforeNext =
      (await store.ttl(namespacedKey)) ?? durationSeconds * 1000;

    return {
      allowed: count <= limit,
      limit,
      remaining: Math.max(0, limit - count),
      msBeforeNext,
    };
  }

  reset(key: string): Promise<boolean> {
    return this.cache
      .store(this.options.driver)
      .forget(this.options.prefix + key);
  }
}
