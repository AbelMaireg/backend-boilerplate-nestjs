import { createId } from '@paralleldrive/cuid2';
import type { MemoryStoreOptions } from '../cache-module-options.interface.js';
import {
  LockTimeoutException,
  type CacheLock,
  type CacheStore,
  type CacheTtl,
  type LockProvider,
  type TaggableStore,
} from '../interfaces/cache-store.interface.js';
import { ttlToSeconds } from '../ttl.util.js';

interface Entry {
  value: unknown;
  expiresAt: number | null;
}

interface LockEntry {
  owner: string;
  expiresAt: number | null;
}

/**
 * In-process store backed by a Map. Always available, zero external dependencies.
 * Supports atomic (single-process) locks and tag-based invalidation.
 */
export class MemoryCacheStore
  implements CacheStore, LockProvider, TaggableStore
{
  readonly taggable = true as const;

  private readonly entries = new Map<string, Entry>();
  private readonly locks = new Map<string, LockEntry>();

  constructor(
    private readonly prefix: string,
    private readonly options: MemoryStoreOptions,
  ) {}

  getPrefix(): string {
    return this.prefix;
  }

  async get<T = unknown>(key: string): Promise<T | undefined> {
    const entry = this.entries.get(this.prefix + key);
    if (!entry) return undefined;
    if (this.isExpired(entry)) {
      this.entries.delete(this.prefix + key);
      return undefined;
    }
    return entry.value as T;
  }

  async many<T = unknown>(
    keys: string[],
  ): Promise<Record<string, T | undefined>> {
    const result: Record<string, T | undefined> = {};
    for (const key of keys) result[key] = await this.get<T>(key);
    return result;
  }

  async put(key: string, value: unknown, ttl: CacheTtl): Promise<boolean> {
    const seconds = ttlToSeconds(ttl);
    if (seconds !== null && seconds <= 0) {
      this.entries.delete(this.prefix + key);
      return true;
    }
    this.entries.set(this.prefix + key, {
      value,
      expiresAt: seconds === null ? null : Date.now() + seconds * 1000,
    });
    this.evict();
    return true;
  }

  async putMany(
    values: Record<string, unknown>,
    ttl: CacheTtl,
  ): Promise<boolean> {
    for (const [key, value] of Object.entries(values)) {
      await this.put(key, value, ttl);
    }
    return true;
  }

  async add(key: string, value: unknown, ttl: CacheTtl): Promise<boolean> {
    if ((await this.get(key)) !== undefined) return false;
    return this.put(key, value, ttl);
  }

  async increment(key: string, amount = 1): Promise<number> {
    const entry = this.entries.get(this.prefix + key);
    const current =
      entry && !this.isExpired(entry) && typeof entry.value === 'number'
        ? entry.value
        : 0;
    const next = current + amount;
    this.entries.set(this.prefix + key, {
      value: next,
      expiresAt: entry && !this.isExpired(entry) ? entry.expiresAt : null,
    });
    return next;
  }

  async decrement(key: string, amount = 1): Promise<number> {
    return this.increment(key, -amount);
  }

  async forever(key: string, value: unknown): Promise<boolean> {
    return this.put(key, value, null);
  }

  async forget(key: string): Promise<boolean> {
    this.entries.delete(this.prefix + key);
    return true;
  }

  async flush(): Promise<boolean> {
    this.entries.clear();
    return true;
  }

  async ttl(key: string): Promise<number | null> {
    const entry = this.entries.get(this.prefix + key);
    if (!entry || this.isExpired(entry) || entry.expiresAt === null) {
      return null;
    }
    return Math.max(0, entry.expiresAt - Date.now());
  }

  createLock(name: string, seconds = 0, owner?: string): CacheLock {
    return new MemoryLock(
      this.locks,
      this.prefix + 'lock:' + name,
      name,
      seconds,
      owner ?? createId(),
    );
  }

  restoreLock(name: string, owner: string): CacheLock {
    return this.createLock(name, 0, owner);
  }

  private isExpired(entry: Entry): boolean {
    return entry.expiresAt !== null && entry.expiresAt <= Date.now();
  }

  private evict(): void {
    if (this.options.maxItems <= 0) return;
    while (this.entries.size > this.options.maxItems) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      this.entries.delete(oldest);
    }
  }
}

class MemoryLock implements CacheLock {
  constructor(
    private readonly locks: Map<string, LockEntry>,
    private readonly storageKey: string,
    private readonly name: string,
    private readonly seconds: number,
    private readonly ownerId: string,
  ) {}

  async acquire(): Promise<boolean> {
    const existing = this.locks.get(this.storageKey);
    if (existing && !this.isExpired(existing)) return false;
    this.locks.set(this.storageKey, {
      owner: this.ownerId,
      expiresAt: this.seconds > 0 ? Date.now() + this.seconds * 1000 : null,
    });
    return true;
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
      await sleep(100);
    }
    if (!callback) return true;
    try {
      return await callback();
    } finally {
      await this.release();
    }
  }

  async release(): Promise<boolean> {
    const existing = this.locks.get(this.storageKey);
    if (existing && existing.owner === this.ownerId) {
      this.locks.delete(this.storageKey);
      return true;
    }
    return false;
  }

  async forceRelease(): Promise<void> {
    this.locks.delete(this.storageKey);
  }

  owner(): string {
    return this.ownerId;
  }

  private isExpired(entry: LockEntry): boolean {
    return entry.expiresAt !== null && entry.expiresAt <= Date.now();
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
