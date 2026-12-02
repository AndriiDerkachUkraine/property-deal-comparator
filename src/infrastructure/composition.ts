import { createHash } from 'node:crypto';
import { Redis } from '@upstash/redis';
import { todayInJerusalem } from '@/domain/dates';
import type { AnalyzeDeps } from '@/application/use-cases/analyze-listing';
import type { ParseDeps } from '@/application/use-cases/parse-listing';
import { InfraError, type UsageGuard } from '@/application/ports/usage-guard';
import type { ParseCache } from '@/application/ports/parse-cache';
import { ExtractorError, type ListingExtractor } from '@/application/ports/listing-extractor';
import { dataset } from './data/dataset';
import { createInMemoryDealRepository } from './data/deal-repository';
import { createAnthropicExtractor } from './llm/anthropic-extractor';
import { createOpenAIExtractor } from './llm/openai-extractor';
import { PROMPT_VERSION, SCHEMA_VERSION } from './llm/prompt';
import { createUpstashGuard } from './redis/upstash-guard';
import { createUpstashCache } from './redis/upstash-cache';
import neighborhoodAliases from '../../data/reference/neighborhood-aliases.json';
import cityAliases from '../../data/reference/city-aliases.json';

const repo = createInMemoryDealRepository(dataset.deals);

export function getAnalyzeDeps(): AnalyzeDeps {
  return { repo, dataset, neighborhoodAliases, asOfDate: todayInJerusalem() };
}

const failingGuard: UsageGuard = {
  checkRate: async () => { throw new InfraError('redis not configured'); },
  isBreakerOpen: async () => { throw new InfraError('redis not configured'); },
  reserveCall: async () => { throw new InfraError('redis not configured'); },
  recordFailure: async () => undefined,
};
const noCache: ParseCache = { get: async () => null, set: async () => undefined };
const missingExtractor = (model: string): ListingExtractor => ({ model, extract: async () => { throw new ExtractorError('unavailable'); } });

function buildExtractor(): ListingExtractor {
  const provider = process.env.LLM_PROVIDER ?? 'anthropic';
  const model = process.env.LLM_MODEL ?? 'claude-haiku-5-5';
  if (provider === 'openai') return process.env.OPENAI_API_KEY ? createOpenAIExtractor({ apiKey: process.env.OPENAI_API_KEY, model }) : missingExtractor(model);
  return process.env.ANTHROPIC_API_KEY ? createAnthropicExtractor({ apiKey: process.env.ANTHROPIC_API_KEY, model }) : missingExtractor(model);
}

let parseDeps: Omit<ParseDeps, 'log'> | null = null;

export function getParseDeps(requestId: string): ParseDeps {
  return { ...sharedParseDeps(), log: (entry) => console.log(JSON.stringify({ event: 'parse', requestId, ...entry })) };
}

function sharedParseDeps(): Omit<ParseDeps, 'log'> {
  if (parseDeps) return parseDeps;
  const redis = process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN ? Redis.fromEnv() : null;
  parseDeps = {
    extractor: buildExtractor(),
    guard: redis ? createUpstashGuard(redis) : failingGuard,
    cache: redis ? createUpstashCache(redis) : noCache,
    refs: { cityAliases },
    config: { dailyCap: Number(process.env.LLM_DAILY_CAP ?? 500), llmTimeoutMs: 8000, overallDeadlineMs: 12000, promptVersion: PROMPT_VERSION, schemaVersion: SCHEMA_VERSION },
    now: () => Date.now(),
    today: () => todayInJerusalem(),
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    hash: (t) => createHash('sha256').update(t).digest('hex'),
  };
  return parseDeps;
}
