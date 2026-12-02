import { Redis } from '@upstash/redis';
import { createUpstashGuard } from '@/infrastructure/redis/upstash-guard';

async function main() {
  const redis = Redis.fromEnv();
  const guard = createUpstashGuard(redis);
  const day = `smoke-${Date.now()}`;
  const results = [await guard.reserveCall(day, 2), await guard.reserveCall(day, 2), await guard.reserveCall(day, 2)];
  const ttl = await redis.ttl(`llm:calls:${day}`);
  console.log({ results, ttl });
  await redis.del(`llm:calls:${day}`);
  if (JSON.stringify(results) !== '[true,true,false]' || ttl <= 0) { console.error('SMOKE FAILED'); process.exit(1); }
  console.log('SMOKE OK');
}

main().catch((e) => { console.error(e); process.exit(1); });
