import type { Redis } from '@upstash/redis';
import { Ratelimit } from '@upstash/ratelimit';
import { InfraError, type UsageGuard } from '@/application/ports/usage-guard';
import { withTimeout, REDIS_OP_TIMEOUT_MS } from './with-timeout';

const BUDGET_TTL_SECONDS = 48 * 3600;
const BREAKER_FAILURES = 5;
const BREAKER_WINDOW_SECONDS = 60;

const RESERVE_LUA = `local v = redis.call('INCR', KEYS[1]) if v == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end return v`;
const FAILURE_LUA = `local v = redis.call('INCR', KEYS[1]) if v == 1 then redis.call('EXPIRE', KEYS[1], ARGV[2]) end if v >= tonumber(ARGV[1]) then redis.call('SET', KEYS[2], '1', 'EX', ARGV[2]) end return v`;

export function createUpstashGuard(redis: Redis): UsageGuard {
  const ratelimit = new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(20, '1 h'), prefix: 'rl:parse', timeout: REDIS_OP_TIMEOUT_MS });
  return {
    async checkRate(ip) {
      const r = await withTimeout(ratelimit.limit(ip), REDIS_OP_TIMEOUT_MS + 200);
      if (r.reason === 'timeout') throw new InfraError('ratelimit timeout');
      return r.success;
    },
    async isBreakerOpen() {
      return (await withTimeout(redis.exists('llm:breaker'))) === 1;
    },
    async reserveCall(day, cap) {
      const v = Number(await withTimeout(redis.eval(RESERVE_LUA, [`llm:calls:${day}`], [String(BUDGET_TTL_SECONDS)])));
      return v <= cap;
    },
    async recordFailure() {
      await withTimeout(redis.eval(FAILURE_LUA, ['llm:fail', 'llm:breaker'], [String(BREAKER_FAILURES), String(BREAKER_WINDOW_SECONDS)]));
    },
  };
}
