import { createId } from '@paralleldrive/cuid2';
import { Redis } from 'ioredis';
import type { RedisStoreOptions } from '../cache-module-options.interface.js';
import {
  LockTimeoutException,
  type CacheLock,
  type CacheStore,
  type CacheTtl,
  type LockProvider,
  type TaggableStore,
} from '../interfaces/cache-store.interface.js';
import { ttlToSeconds } from '../ttl.util.js';

/** Release only if we still own the lock (compare-and-delete). */
const RELEASE_SCRIPT = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end`;

/**
 * Redis-backed store using ioredis. Values are JSON-serialised. Supports atomic locks
 * (SET NX PX + owner token) and tag-based invalidation.
 */
export class RedisCacheStore
  implements CacheStore, LockProvider, TaggableStore
{
  readonly taggable = true as const;

  private readonly client: Redis;

  constructor(
    private readonly prefix: string,
    options: RedisStoreOptions,
  ) {
    this.client = options.url
      ? new Redis(options.url)
      : new Redis({
          host: options.host,
          port: options.port,
          password: options.password,
          db: options.db,
        });
  }

  getPrefix(): string {
    return this.prefix;
  }

  async get<T = unknown>(key: string): Promise<T | undefined> {
    const raw = await this.client.get(this.prefix + key);
    return raw === null ? undefined : (JSON.parse(raw) as T);
  }

  async many<T = unknown>(
    keys: string[],
  ): Promise<Record<string, T | undefined>> {
    const result: Record<string, T | undefined> = {};
    if (keys.length === 0) return result;
    const raw = await this.client.mget(keys.map((k) => this.prefix + k));
    keys.forEach((key, i) => {
      const value = raw[i];
      result[key] = value === null ? undefined : (JSON.parse(value) as T);
    });
    return result;
  }

  async put(key: string, value: unknown, ttl: CacheTtl): Promise<boolean> {
    const seconds = ttlToSeconds(ttl);
    if (seconds !== null && seconds <= 0) {
      await this.client.del(this.prefix + key);
      return true;
    }
    const payload = JSON.stringify(value);
    if (seconds === null) await this.client.set(this.prefix + key, payload);
    else await this.client.set(this.prefix + key, payload, 'EX', seconds);
    return true;
  }

  async putMany(
    values: Record<string, unknown>,
    ttl: CacheTtl,
  ): Promise<boolean> {
    const pipeline = this.client.pipeline();
    const seconds = ttlToSeconds(ttl);
    for (const [key, value] of Object.entries(values)) {
      const payload = JSON.stringify(value);
      if (seconds === null) pipeline.set(this.prefix + key, payload);
      else if (seconds > 0)
        pipeline.set(this.prefix + key, payload, 'EX', seconds);
    }
    await pipeline.exec();
    return true;
  }

  async add(key: string, value: unknown, ttl: CacheTtl): Promise<boolean> {
    const seconds = ttlToSeconds(ttl);
    if (seconds !== null && seconds <= 0) return false;
    const payload = JSON.stringify(value);
    const result =
      seconds === null
        ? await this.client.set(this.prefix + key, payload, 'NX')
        : await this.client.set(
            this.prefix + key,
            payload,
            'EX',
            seconds,
            'NX',
          );
    return result === 'OK';
  }

  async increment(key: string, amount = 1): Promise<number> {
    return this.client.incrby(this.prefix + key, amount);
  }

  async decrement(key: string, amount = 1): Promise<number> {
    return this.client.decrby(this.prefix + key, amount);
  }

  async forever(key: string, value: unknown): Promise<boolean> {
    return this.put(key, value, null);
  }

  async forget(key: string): Promise<boolean> {
    await this.client.del(this.prefix + key);
    return true;
  }

  async flush(): Promise<boolean> {
    let cursor = '0';
    do {
      const [next, keys] = await this.client.scan(
        cursor,
        'MATCH',
        this.prefix + '*',
        'COUNT',
        100,
      );
      cursor = next;
      if (keys.length > 0) await this.client.unlink(...keys);
    } while (cursor !== '0');
    return true;
  }

  async ttl(key: string): Promise<number | null> {
    const ms = await this.client.pttl(this.prefix + key);
    return ms >= 0 ? ms : null; // -2 missing key, -1 no expiry
  }

  async close(): Promise<void> {
    await this.client.quit();
  }

  createLock(name: string, seconds = 0, owner?: string): CacheLock {
    return new RedisLock(
      this.client,
      this.prefix + 'lock:' + name,
      name,
      seconds,
      owner ?? createId(),
    );
  }

  restoreLock(name: string, owner: string): CacheLock {
    return this.createLock(name, 0, owner);
  }
}

class RedisLock implements CacheLock {
  constructor(
    private readonly client: Redis,
    private readonly storageKey: string,
    private readonly name: string,
    private readonly seconds: number,
    private readonly ownerId: string,
  ) {}

  async acquire(): Promise<boolean> {
    const result =
      this.seconds > 0
        ? await this.client.set(
            this.storageKey,
            this.ownerId,
            'PX',
            this.seconds * 1000,
            'NX',
          )
        : await this.client.set(this.storageKey, this.ownerId, 'NX');
    return result === 'OK';
  }

  async get<T>(callback?: () => T | Promise<T>): Promise<T | boolean> {
    const acquired = await this.acquire();
    if (!callback) return acquired;
    if (!acquired) return false;
    try {
      return await callback();
    } finally {
      await this.release();
    }
  }

  async block<T>(
    seconds: number,
    callback?: () => T | Promise<T>,
  ): Promise<T | boolean> {
    const deadline = Date.now() + seconds * 1000;
    while (!(await this.acquire())) {
      if (Date.now() >= deadline) throw new LockTimeoutException(this.name);
      await sleep(150);
    }
    if (!callback) return true;
    try {
      return await callback();
    } finally {
      await this.release();
    }
  }

  async release(): Promise<boolean> {
    const result = await this.client.eval(
      RELEASE_SCRIPT,
      1,
      this.storageKey,
      this.ownerId,
    );
    return result === 1;
  }

  async forceRelease(): Promise<void> {
    await this.client.del(this.storageKey);
  }

  owner(): string {
    return this.ownerId;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
