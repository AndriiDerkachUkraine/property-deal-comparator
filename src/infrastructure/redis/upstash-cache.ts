import type { Redis } from '@upstash/redis';
import type { CachedParse, ParseCache } from '@/application/ports/parse-cache';
import { withTimeout } from './with-timeout';

const CACHE_TTL_SECONDS = 7 * 24 * 3600;

export function createUpstashCache(redis: Redis): ParseCache {
  return {
    get: (key) => withTimeout(redis.get<CachedParse>(key)),
    set: async (key, value) => { await withTimeout(redis.set(key, value, { ex: CACHE_TTL_SECONDS })); },
  };
}
