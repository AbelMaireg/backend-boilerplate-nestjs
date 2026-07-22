/** Relative seconds, an absolute expiry date, or `null`/`undefined` for "store forever". */
export type CacheTtl = number | Date | null | undefined;

/**
 * Low-level storage contract that every cache driver implements. It covers only raw reads and
 * writes; the higher-level ergonomics (remember/pull/has) live in CacheRepository so every driver
 * gets them for free.
 */
export interface CacheStore {
  /** Read a single key. Resolves `undefined` when the key is absent or expired. */
  get<T = unknown>(key: string): Promise<T | undefined>;
  /** Read several keys at once, keyed by the requested key (missing entries are `undefined`). */
  many<T = unknown>(keys: string[]): Promise<Record<string, T | undefined>>;
  /** Write a key with the given TTL, overwriting any existing value. Resolves true on success. */
  put(key: string, value: unknown, ttl: CacheTtl): Promise<boolean>;
  /** Write several key/value pairs under a shared TTL in one call. */
  putMany(values: Record<string, unknown>, ttl: CacheTtl): Promise<boolean>;
  /** Store only if the key is absent. Returns true when it was written. */
  add(key: string, value: unknown, ttl: CacheTtl): Promise<boolean>;
  /** Atomically add `amount` (default 1) to a numeric key, creating it at 0 first. Returns the new value. */
  increment(key: string, amount?: number): Promise<number>;
  /** Atomically subtract `amount` (default 1) from a numeric key. Returns the new value. */
  decrement(key: string, amount?: number): Promise<number>;
  /** Write a key with no expiry (until explicitly forgotten or flushed). */
  forever(key: string, value: unknown): Promise<boolean>;
  /** Remove a single key. Resolves true even if the key was already absent. */
  forget(key: string): Promise<boolean>;
  /** Remove every key owned by this store (scoped to its prefix). */
  flush(): Promise<boolean>;
  /** Remaining time-to-live in ms for a key, or null when absent or set to never expire. */
  ttl(key: string): Promise<number | null>;
  /** The key prefix this store applies to every entry. */
  getPrefix(): string;
  /** Release any backing resources (e.g. a redis connection). Optional. */
  close?(): Promise<void>;
}

/**
 * A named mutual-exclusion lock. `owner()` returns a token that lets a different process restore
 * and release the same lock via `LockProvider.restoreLock`.
 */
export interface CacheLock {
  /** Non-blocking acquire. Resolves true when the lock was obtained. */
  acquire(): Promise<boolean>;
  /**
   * Acquire and, if a callback is given, run it inside the lock and auto-release afterwards
   * (returning the callback's result). Without a callback, behaves like `acquire()`.
   */
  get<T>(callback?: () => T | Promise<T>): Promise<T | boolean>;
  /**
   * Wait up to `seconds` for the lock, throwing on timeout. With a callback, runs it inside
   * the lock and auto-releases.
   */
  block<T>(
    seconds: number,
    callback?: () => T | Promise<T>,
  ): Promise<T | boolean>;
  /** Release the lock, but only if this instance still owns it. Returns true when released. */
  release(): Promise<boolean>;
  /** The owner token identifying this lock holder, for restoring the lock elsewhere. */
  owner(): string;
  /** Release the lock regardless of owner. */
  forceRelease(): Promise<void>;
}

/** A store that can mint atomic locks. */
export interface LockProvider {
  /** Create a lock held for up to `seconds` (0 = no auto-expiry), optionally with a fixed owner token. */
  createLock(name: string, seconds?: number, owner?: string): CacheLock;
  /** Rebuild a lock handle from an owner token so another process can release it. */
  restoreLock(name: string, owner: string): CacheLock;
}

/** Marker for stores that support tag-based invalidation (memory, redis). */
export interface TaggableStore {
  readonly taggable: true;
}

/** Narrows a store to one that can mint atomic locks. */
export function isLockProvider(
  store: CacheStore,
): store is CacheStore & LockProvider {
  return typeof (store as Partial<LockProvider>).createLock === 'function';
}

/** Narrows a store to one that supports tag-based invalidation. */
export function isTaggable(
  store: CacheStore,
): store is CacheStore & TaggableStore {
  return (store as Partial<TaggableStore>).taggable === true;
}

/** Thrown when `block()`/`get(callback)` cannot obtain a lock within the allotted time. */
export class LockTimeoutException extends Error {
  constructor(name: string) {
    super(`Unable to acquire lock [${name}] within the allotted time`);
    this.name = 'LockTimeoutException';
  }
}
