import { createHash } from 'node:crypto';
import { createId } from '@paralleldrive/cuid2';
import type {
  CacheStore,
  CacheTtl,
} from '../interfaces/cache-store.interface.js';

type DefaultValue<T> = T | (() => T | Promise<T>);

async function resolveDefault<T>(
  value?: DefaultValue<T>,
): Promise<T | undefined> {
  return typeof value === 'function'
    ? await (value as () => T | Promise<T>)()
    : value;
}

/**
 * A tag-scoped view over a store, using a tag-versioning strategy: each tag maps to a random
 * version id; a tagged entry's physical key is namespaced by a hash of the current tag ids.
 * Flushing a tag mints a new id, so every namespace that referenced it is invalidated at once —
 * no key enumeration required. Works identically for the memory and redis stores.
 */
export class TaggedCache {
  constructor(
    private readonly store: CacheStore,
    private readonly tags: string[],
    private readonly defaultTtl?: number,
  ) {}

  async get<T = unknown>(
    key: string,
    defaultValue?: DefaultValue<T>,
  ): Promise<T | undefined> {
    const value = await this.store.get<T>(await this.taggedKey(key));
    return value !== undefined ? value : resolveDefault(defaultValue);
  }

  async has(key: string): Promise<boolean> {
    return (await this.store.get(await this.taggedKey(key))) !== undefined;
  }

  async put(key: string, value: unknown, ttl?: CacheTtl): Promise<boolean> {
    return this.store.put(
      await this.taggedKey(key),
      value,
      this.resolveTtl(ttl),
    );
  }

  async add(key: string, value: unknown, ttl?: CacheTtl): Promise<boolean> {
    return this.store.add(
      await this.taggedKey(key),
      value,
      this.resolveTtl(ttl),
    );
  }

  async forever(key: string, value: unknown): Promise<boolean> {
    return this.store.forever(await this.taggedKey(key), value);
  }

  async forget(key: string): Promise<boolean> {
    return this.store.forget(await this.taggedKey(key));
  }

  async pull<T = unknown>(
    key: string,
    defaultValue?: DefaultValue<T>,
  ): Promise<T | undefined> {
    const value = await this.get<T>(key, defaultValue);
    await this.forget(key);
    return value;
  }

  async remember<T>(
    key: string,
    ttl: CacheTtl,
    callback: () => T | Promise<T>,
  ): Promise<T> {
    const taggedKey = await this.taggedKey(key);
    const existing = await this.store.get<T>(taggedKey);
    if (existing !== undefined) return existing;
    const value = await callback();
    await this.store.put(taggedKey, value, this.resolveTtl(ttl));
    return value;
  }

  async rememberForever<T>(
    key: string,
    callback: () => T | Promise<T>,
  ): Promise<T> {
    return this.remember(key, null, callback);
  }

  /** Invalidate every entry tagged with any of this view's tags. */
  async flush(): Promise<boolean> {
    for (const tag of this.tags) {
      await this.store.forever(this.tagIdKey(tag), createId());
    }
    return true;
  }

  private resolveTtl(ttl?: CacheTtl): CacheTtl {
    return ttl === undefined ? (this.defaultTtl ?? null) : ttl;
  }

  private tagIdKey(tag: string): string {
    return `tag:${tag}:id`;
  }

  private async tagId(tag: string): Promise<string> {
    const idKey = this.tagIdKey(tag);
    let id = await this.store.get<string>(idKey);
    if (!id) {
      id = createId();
      await this.store.forever(idKey, id);
    }
    return id;
  }

  private async namespace(): Promise<string> {
    const ids = await Promise.all(this.tags.map((tag) => this.tagId(tag)));
    return createHash('sha1').update(ids.join('|')).digest('hex');
  }

  private async taggedKey(key: string): Promise<string> {
    return `${await this.namespace()}:${key}`;
  }
}
