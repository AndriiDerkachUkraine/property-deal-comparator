import { describe, it, expect, vi } from 'vitest';
import { parseListing, type ParseDeps } from '@/application/use-cases/parse-listing';
import { ExtractorError, type ListingExtractor } from '@/application/ports/listing-extractor';
import { InfraError, type UsageGuard } from '@/application/ports/usage-guard';
import type { CachedParse, ParseCache } from '@/application/ports/parse-cache';
import { makeRaw } from '../helpers/raw';
import cityAliases from '../../data/reference/city-aliases.json';

const TEXT = 'דירת 4 חד\' בחולון, 95 מ"ר';
const goodRaw = makeRaw({
  city: { value: 'חולון', evidence: 'בחולון' }, propertyType: { value: 'דירה', evidence: 'דירת' },
  rooms: { value: 4, evidence: "4 חד'" }, sizeSqm: { value: 95, evidence: '95 מ"ר' },
});

type Mode = 'ok' | 'hang' | 'down' | 'garbage';
function fakeExtractor(mode: Mode) {
  const calls = { n: 0 };
  const extractor: ListingExtractor = {
    model: 'fake-model',
    async extract(_t, signal) {
      calls.n += 1;
      if (mode === 'down') throw new ExtractorError('unavailable');
      if (mode === 'garbage') return { raw: { nope: true }, usage: { inputTokens: 10, outputTokens: 5 } };
      if (mode === 'hang') return new Promise((_, rej) => signal.addEventListener('abort', () => rej(new ExtractorError('timeout'))));
      return { raw: goodRaw, usage: { inputTokens: 2000, outputTokens: 400 } };
    },
  };
  return { extractor, calls };
}

function fakeGuard(o: { cap?: number; breaker?: boolean; failOn?: keyof UsageGuard; rateOk?: boolean } = {}) {
  const state = { reserved: 0, failures: 0 };
  const guard: UsageGuard = {
    async checkRate() { if (o.failOn === 'checkRate') throw new InfraError('down'); return o.rateOk ?? true; },
    async isBreakerOpen() { if (o.failOn === 'isBreakerOpen') throw new InfraError('down'); return o.breaker ?? state.failures >= 5; },
    async reserveCall(_day, cap) { if (o.failOn === 'reserveCall') throw new InfraError('down'); state.reserved += 1; return state.reserved <= (o.cap ?? cap); },
    async recordFailure() { state.failures += 1; },
  };
  return { guard, state };
}

function fakeCache(failSet = false) {
  const store = new Map<string, CachedParse>();
  const cache: ParseCache = { async get(k) { return store.get(k) ?? null; }, async set(k, v) { if (failSet) throw new InfraError('down'); store.set(k, v); } };
  return { cache, store };
}

function deps(p: Partial<ParseDeps> = {}): ParseDeps {
  return {
    extractor: fakeExtractor('ok').extractor, cache: fakeCache().cache, guard: fakeGuard().guard, refs: { cityAliases },
    config: { dailyCap: 500, llmTimeoutMs: 50, overallDeadlineMs: 200, promptVersion: 'p1', schemaVersion: 's1' },
    now: () => Date.now(), today: () => '2026-12-02', sleep: async () => {}, hash: (t) => `h${t.length}`, log: () => {},
    ...p,
  };
}
const input = { text: TEXT, ip: '1.1.1.1', simulate: null };

describe('parseListing', () => {
  it('returns validated fields with spans and caches values (not text)', async () => {
    const c = fakeCache();
    const r = await parseListing(input, deps({ cache: c.cache }));
    expect(r.ok && r.body.fields.rooms).toMatchObject({ value: 4, status: 'extracted' });
    expect(r.ok && r.body.source).toBe('llm');
    expect(JSON.stringify([...c.store.values()])).not.toContain('בחולון');
  });
  it('cache hit → 0 provider calls, still revalidated', async () => {
    const c = fakeCache(); const e = fakeExtractor('ok');
    await parseListing(input, deps({ cache: c.cache, extractor: e.extractor }));
    const r = await parseListing(input, deps({ cache: c.cache, extractor: e.extractor }));
    expect(e.calls.n).toBe(1);
    expect(r.ok && r.body.source).toBe('cache');
    expect(r.ok && r.body.fields.sizeSqm.value).toBe(95);
  });
  it('timeout → 504, exactly one call, nothing cached, reservation kept', async () => {
    const c = fakeCache(); const e = fakeExtractor('hang'); const g = fakeGuard();
    const r = await parseListing(input, deps({ cache: c.cache, extractor: e.extractor, guard: g.guard }));
    expect(r).toEqual({ ok: false, status: 504, code: 'timeout' });
    expect(e.calls.n).toBe(1);
    expect(c.store.size).toBe(0);
    expect(g.state.reserved).toBe(1);
  });
  it('provider down → 503 and failure recorded; invalid output → 502', async () => {
    const g = fakeGuard();
    expect(await parseListing(input, deps({ extractor: fakeExtractor('down').extractor, guard: g.guard }))).toEqual({ ok: false, status: 503, code: 'ai_unavailable' });
    expect(g.state.failures).toBe(1);
    expect(await parseListing(input, deps({ extractor: fakeExtractor('garbage').extractor }))).toEqual({ ok: false, status: 502, code: 'invalid_output' });
  });
  it('open breaker → 503 without calling the provider', async () => {
    const e = fakeExtractor('ok');
    const r = await parseListing(input, deps({ extractor: e.extractor, guard: fakeGuard({ breaker: true }).guard }));
    expect(r).toMatchObject({ status: 503, code: 'ai_unavailable' });
    expect(e.calls.n).toBe(0);
  });
  it('budget: at cap−1 two parallel requests make exactly one call', async () => {
    const e = fakeExtractor('ok'); const g = fakeGuard({ cap: 1 });
    const d = deps({ extractor: e.extractor, guard: g.guard, hash: (t) => t });
    const [a, b] = await Promise.all([parseListing({ ...input, text: TEXT + ' א' }, d), parseListing({ ...input, text: TEXT + ' ב' }, d)]);
    expect(e.calls.n).toBe(1);
    expect([a, b].filter((x) => !x.ok).map((x) => !x.ok && x.code)).toEqual(['budget_exhausted']);
  });
  it.each(['checkRate', 'isBreakerOpen', 'reserveCall'] as const)('Redis failure in %s → 503 fail-closed, no call', async (failOn) => {
    const e = fakeExtractor('ok');
    expect(await parseListing(input, deps({ extractor: e.extractor, guard: fakeGuard({ failOn }).guard }))).toMatchObject({ status: 503 });
    expect(e.calls.n).toBe(0);
  });
  it('cache write failure after success still returns the result', async () => {
    const r = await parseListing(input, deps({ cache: fakeCache(true).cache }));
    expect(r.ok).toBe(true);
  });
  it('rate limited → 429; empty / too long → 422', async () => {
    expect(await parseListing(input, deps({ guard: fakeGuard({ rateOk: false }).guard }))).toMatchObject({ status: 429, code: 'rate_limited' });
    expect(await parseListing({ ...input, text: '  ' }, deps())).toMatchObject({ status: 422, code: 'empty_text' });
    expect(await parseListing({ ...input, text: 'א'.repeat(2001) }, deps())).toMatchObject({ status: 422, code: 'too_long' });
  });
  it('simulation never touches provider, budget or breaker', async () => {
    const e = fakeExtractor('ok'); const g = fakeGuard();
    const d = deps({ extractor: e.extractor, guard: g.guard });
    expect(await parseListing({ ...input, simulate: 'llm_down' }, d)).toMatchObject({ status: 503 });
    expect(await parseListing({ ...input, simulate: 'timeout' }, d)).toMatchObject({ status: 504 });
    expect([e.calls.n, g.state.reserved, g.state.failures]).toEqual([0, 0, 0]);
  });
  it('logs no listing text', async () => {
    const log = vi.fn();
    await parseListing(input, deps({ log }));
    expect(JSON.stringify(log.mock.calls)).not.toContain('חולון');
  });
});
