import type { CacheTtl } from './interfaces/cache-store.interface.js';

/**
 * Normalise a CacheTtl to whole seconds.
 * - `null`/`undefined` → `null` (store forever)
 * - a `Date` → seconds from now (may be <= 0 if already past)
 * - a number → itself, floored
 */
export function ttlToSeconds(ttl: CacheTtl): number | null {
  if (ttl === null || ttl === undefined) return null;
  if (ttl instanceof Date) {
    return Math.floor((ttl.getTime() - Date.now()) / 1000);
  }
  return Math.floor(ttl);
}
