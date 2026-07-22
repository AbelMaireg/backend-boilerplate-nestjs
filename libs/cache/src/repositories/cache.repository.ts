import type { LoggerService } from 'logger/logger';
import {
  isLockProvider,
  isTaggable,
  type CacheLock,
  type CacheStore,
  type CacheTtl,
} from '../interfaces/cache-store.interface.js';
import { TaggedCache } from './tagged-cache.repository.js';

type DefaultValue<T> = T | (() => T | Promise<T>);

export interface CacheRepositoryOptions {
  storeName: string;
  defaultTtl?: number;
  logHits: boolean;
}

async function resolveDefault<T>(
  value?: DefaultValue<T>,
): Promise<T | undefined> {
  return typeof value === 'function'
    ? await (value as () => T | Promise<T>)()
    : value;
}

/**
 * High-level cache API over a single {@link CacheStore}: `get`/`has`/`pull`, the `remember`
 * family, plus locks and tags. Every store gets these ergonomics for free; drivers only implement
 * the low-level contract.
 */
export class CacheRepository {
  constructor(
    private readonly store: CacheStore,
    private readonly logger: LoggerService,
    private readonly options: CacheRepositoryOptions,
  ) {}

  getStore(): CacheStore {
    return this.store;
  }

  async get<T = unknown>(
    key: string,
    defaultValue?: DefaultValue<T>,
  ): Promise<T | undefined> {
    const value = await this.store.get<T>(key);
    const hit = value !== undefined;
    this.logAccess(key, hit);
    return hit ? value : resolveDefault(defaultValue);
  }

  async many<T = unknown>(
    keys: string[],
  ): Promise<Record<string, T | undefined>> {
    return this.store.many<T>(keys);
  }

  async has(key: string): Promise<boolean> {
    return (await this.store.get(key)) !== undefined;
  }

  async missing(key: string): Promise<boolean> {
    return !(await this.has(key));
  }

  async put(key: string, value: unknown, ttl?: CacheTtl): Promise<boolean> {
    const written = await this.store.put(key, value, this.resolveTtl(ttl));
    this.logWrite(key);
    return written;
  }

  async putMany(
    values: Record<string, unknown>,
    ttl?: CacheTtl,
  ): Promise<boolean> {
    return this.store.putMany(values, this.resolveTtl(ttl));
  }

  async add(key: string, value: unknown, ttl?: CacheTtl): Promise<boolean> {
    return this.store.add(key, value, this.resolveTtl(ttl));
  }

  async forever(key: string, value: unknown): Promise<boolean> {
    const written = await this.store.forever(key, value);
    this.logWrite(key);
    return written;
  }

  async pull<T = unknown>(
    key: string,
    defaultValue?: DefaultValue<T>,
  ): Promise<T | undefined> {
    const value = await this.get<T>(key, defaultValue);
    await this.store.forget(key);
    return value;
  }

  async remember<T>(
    key: string,
    ttl: CacheTtl,
    callback: () => T | Promise<T>,
  ): Promise<T> {
    const existing = await this.store.get<T>(key);
    if (existing !== undefined) {
      this.logAccess(key, true);
      return existing;
    }
    this.logAccess(key, false);
    const value = await callback();
    await this.store.put(key, value, this.resolveTtl(ttl));
    return value;
  }

  async rememberForever<T>(
    key: string,
    callback: () => T | Promise<T>,
  ): Promise<T> {
    return this.remember(key, null, callback);
  }

  async increment(key: string, amount = 1): Promise<number> {
    return this.store.increment(key, amount);
  }

  async decrement(key: string, amount = 1): Promise<number> {
    return this.store.decrement(key, amount);
  }

  async forget(key: string): Promise<boolean> {
    const forgotten = await this.store.forget(key);
    this.logForget(key);
    return forgotten;
  }

  async flush(): Promise<boolean> {
    return this.store.flush();
  }

  async ttl(key: string): Promise<number | null> {
    return this.store.ttl(key);
  }

  lock(name: string, seconds?: number, owner?: string): CacheLock {
    if (!isLockProvider(this.store)) {
      throw new Error(
        `Cache store [${this.options.storeName}] does not support atomic locks`,
      );
    }
    return this.store.createLock(name, seconds, owner);
  }

  restoreLock(name: string, owner: string): CacheLock {
    if (!isLockProvider(this.store)) {
      throw new Error(
        `Cache store [${this.options.storeName}] does not support atomic locks`,
      );
    }
    return this.store.restoreLock(name, owner);
  }

  tags(names: string | string[]): TaggedCache {
    if (!isTaggable(this.store)) {
      throw new Error(
        `Cache store [${this.options.storeName}] does not support tags`,
      );
    }
    return new TaggedCache(
      this.store,
      Array.isArray(names) ? names : [names],
      this.options.defaultTtl,
    );
  }

  private resolveTtl(ttl?: CacheTtl): CacheTtl {
    return ttl === undefined ? (this.options.defaultTtl ?? null) : ttl;
  }

  private logAccess(key: string, hit: boolean): void {
    if (!this.options.logHits) return;
    this.logger.addContext({
      cache_store: this.options.storeName,
      cache_key: key,
      cache_hit: hit,
    });
    this.logger.debug(
      `cache ${hit ? 'hit' : 'miss'}: ${key}`,
      'CacheRepository',
    );
  }

  private logWrite(key: string): void {
    if (!this.options.logHits) return;
    this.logger.debug(`cache write: ${key}`, 'CacheRepository');
  }

  private logForget(key: string): void {
    if (!this.options.logHits) return;
    this.logger.debug(`cache forget: ${key}`, 'CacheRepository');
  }
}
