import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import type { CacheModuleOptions } from './cache-module-options.interface.js';
import { CACHE_MODULE_OPTIONS, CACHE_STORE_REGISTRY } from './cache.tokens.js';
import type {
  CacheLock,
  CacheTtl,
} from './interfaces/cache-store.interface.js';
import type { CacheRepository } from './repositories/cache.repository.js';
import type { TaggedCache } from './repositories/tagged-cache.repository.js';

type DefaultValue<T> = T | (() => T | Promise<T>);

/**
 * Cache facade / manager. Bare methods act on the default store; `store(name)` selects another
 * configured store. Closes stores that hold resources on shutdown.
 */
@Injectable()
export class CacheService implements OnModuleDestroy {
  constructor(
    @Inject(CACHE_STORE_REGISTRY)
    private readonly registry: Map<string, CacheRepository>,
    @Inject(CACHE_MODULE_OPTIONS)
    private readonly options: CacheModuleOptions,
  ) {}

  /** The repository for a named store, or the default store when `name` is omitted. */
  store(name?: string): CacheRepository {
    const target = name ?? this.options.default;
    const repository = this.registry.get(target);
    if (!repository) {
      throw new Error(`Cache store [${target}] is not configured`);
    }
    return repository;
  }

  get<T = unknown>(
    key: string,
    defaultValue?: DefaultValue<T>,
  ): Promise<T | undefined> {
    return this.store().get(key, defaultValue);
  }

  many<T = unknown>(keys: string[]): Promise<Record<string, T | undefined>> {
    return this.store().many<T>(keys);
  }

  has(key: string): Promise<boolean> {
    return this.store().has(key);
  }

  missing(key: string): Promise<boolean> {
    return this.store().missing(key);
  }

  put(key: string, value: unknown, ttl?: CacheTtl): Promise<boolean> {
    return this.store().put(key, value, ttl);
  }

  putMany(values: Record<string, unknown>, ttl?: CacheTtl): Promise<boolean> {
    return this.store().putMany(values, ttl);
  }

  add(key: string, value: unknown, ttl?: CacheTtl): Promise<boolean> {
    return this.store().add(key, value, ttl);
  }

  forever(key: string, value: unknown): Promise<boolean> {
    return this.store().forever(key, value);
  }

  pull<T = unknown>(
    key: string,
    defaultValue?: DefaultValue<T>,
  ): Promise<T | undefined> {
    return this.store().pull(key, defaultValue);
  }

  remember<T>(
    key: string,
    ttl: CacheTtl,
    callback: () => T | Promise<T>,
  ): Promise<T> {
    return this.store().remember(key, ttl, callback);
  }

  rememberForever<T>(key: string, callback: () => T | Promise<T>): Promise<T> {
    return this.store().rememberForever(key, callback);
  }

  increment(key: string, amount = 1): Promise<number> {
    return this.store().increment(key, amount);
  }

  decrement(key: string, amount = 1): Promise<number> {
    return this.store().decrement(key, amount);
  }

  forget(key: string): Promise<boolean> {
    return this.store().forget(key);
  }

  flush(): Promise<boolean> {
    return this.store().flush();
  }

  ttl(key: string): Promise<number | null> {
    return this.store().ttl(key);
  }

  lock(name: string, seconds?: number, owner?: string): CacheLock {
    return this.store().lock(name, seconds, owner);
  }

  restoreLock(name: string, owner: string): CacheLock {
    return this.store().restoreLock(name, owner);
  }

  tags(names: string | string[]): TaggedCache {
    return this.store().tags(names);
  }

  async onModuleDestroy(): Promise<void> {
    for (const repository of this.registry.values()) {
      await repository.getStore().close?.();
    }
  }
}
