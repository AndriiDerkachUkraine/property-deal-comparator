import { validateExtraction, type RawExtraction, type ValidationRefs } from '@/domain/listing/evidence-validation';
import { LISTING_FIELDS, type ListingField, type Span, type ValidatedFields } from '@/domain/listing/fields';
import { MAX_LISTING_CHARS, normalizeListingText } from '@/domain/listing/normalize-text';
import { RawExtractionSchema } from '../parse/extraction-schema';
import { estimateCostUsd } from '../parse/pricing';
import { ExtractorError, type ExtractionUsage, type ListingExtractor } from '../ports/listing-extractor';
import type { CachedParse, ParseCache } from '../ports/parse-cache';
import type { UsageGuard } from '../ports/usage-guard';

export type ParseErrorCode = 'empty_text' | 'too_long' | 'rate_limited' | 'budget_exhausted' | 'ai_unavailable' | 'timeout' | 'invalid_output';
export interface ParseResponse { normalizedText: string; fields: ValidatedFields; extraFeatures: { span: Span }[]; source: 'llm' | 'cache' }
export type ParseOutcome = { ok: true; body: ParseResponse } | { ok: false; status: 422 | 429 | 502 | 503 | 504; code: ParseErrorCode };

export interface ParseConfig { dailyCap: number; llmTimeoutMs: number; overallDeadlineMs: number; promptVersion: string; schemaVersion: string }
export interface ParseLogEntry {
  outcome: string; errorCode: ParseErrorCode | null; latencyMs: number; providerLatencyMs: number | null;
  tokensIn: number | null; tokensOut: number | null; estimatedCostUsd: number | null; model: string;
  promptVersion: string; schemaVersion: string; budgetReserved: boolean; invalidFields: ListingField[];
}
export interface ParseDeps {
  extractor: ListingExtractor; cache: ParseCache; guard: UsageGuard; refs: ValidationRefs; config: ParseConfig;
  now(): number; today(): string; sleep(ms: number): Promise<void>; hash(text: string): string; log(entry: ParseLogEntry): void;
}

const STATUS: Record<ParseErrorCode, 422 | 429 | 502 | 503 | 504> = {
  empty_text: 422, too_long: 422, rate_limited: 429, budget_exhausted: 503, ai_unavailable: 503, timeout: 504, invalid_output: 502,
};

function toCache(fields: ValidatedFields, extra: { span: Span }[]): CachedParse {
  const f = {} as CachedParse['fields'];
  for (const k of LISTING_FIELDS) f[k] = { value: fields[k].value, span: fields[k].span ?? null };
  return { fields: f, extraFeatures: extra.map((e) => e.span) };
}

function fromCache(c: CachedParse, text: string): RawExtraction {
  const raw = { extraFeatures: c.extraFeatures.map(([s, e]) => ({ evidence: text.slice(s, e) })) } as Record<string, unknown>;
  for (const k of LISTING_FIELDS) {
    const { value, span } = c.fields[k];
    raw[k] = span ? { value, evidence: text.slice(span[0], span[1]) } : { value: null, evidence: null };
  }
  return raw as unknown as RawExtraction;
}

export async function parseListing(input: { text: string; ip: string; simulate: 'llm_down' | 'timeout' | null }, deps: ParseDeps): Promise<ParseOutcome> {
  const started = deps.now();
  const { config } = deps;
  const entry: ParseLogEntry = {
    outcome: 'pending', errorCode: null, latencyMs: 0, providerLatencyMs: null, tokensIn: null, tokensOut: null, estimatedCostUsd: null,
    model: deps.extractor.model, promptVersion: config.promptVersion, schemaVersion: config.schemaVersion, budgetReserved: false, invalidFields: [],
  };
  const finish = (o: ParseOutcome, outcome: string): ParseOutcome => {
    deps.log({ ...entry, outcome, errorCode: o.ok ? null : o.code, latencyMs: deps.now() - started });
    return o;
  };
  const fail = (code: ParseErrorCode, outcome: string = code) => finish({ ok: false, status: STATUS[code], code }, outcome);
  const success = (text: string, v: ReturnType<typeof validateExtraction>, source: 'llm' | 'cache') => {
    entry.invalidFields = v.invalidFields;
    const outcome = source === 'cache' ? 'cache_hit' : v.invalidFields.length ? 'partial' : 'llm_ok';
    return finish({ ok: true, body: { normalizedText: text, fields: v.fields, extraFeatures: v.extraFeatures, source } }, outcome);
  };

  if (!input.text.trim()) return fail('empty_text');
  if (input.text.length > MAX_LISTING_CHARS) return fail('too_long');
  const text = normalizeListingText(input.text);

  if (input.simulate === 'llm_down') return fail('ai_unavailable', 'simulated');
  if (input.simulate === 'timeout') { await deps.sleep(config.llmTimeoutMs); return fail('timeout', 'simulated'); }

  const key = `parse:${deps.extractor.model}:${config.promptVersion}:${config.schemaVersion}:${deps.hash(text)}`;
  try {
    if (!(await deps.guard.checkRate(input.ip))) return fail('rate_limited');
    const cached = await deps.cache.get(key);
    if (cached) return success(text, validateExtraction(fromCache(cached, text), text, deps.refs), 'cache');
    if (await deps.guard.isBreakerOpen()) return fail('ai_unavailable', 'breaker_open');
    entry.budgetReserved = await deps.guard.reserveCall(deps.today(), config.dailyCap);
    if (!entry.budgetReserved) return fail('budget_exhausted');
  } catch {
    return fail('ai_unavailable', 'infra_unavailable');
  }

  const controller = new AbortController();
  const remaining = Math.max(0, Math.min(config.llmTimeoutMs, config.overallDeadlineMs - (deps.now() - started)));
  const timer = setTimeout(() => controller.abort(), remaining);
  const providerStart = deps.now();
  let raw: unknown;
  let usage: ExtractionUsage = { inputTokens: null, outputTokens: null };
  const providerFailure = async (code: ParseErrorCode) => {
    await deps.guard.recordFailure().catch(() => undefined);
    return fail(code);
  };
  try {
    ({ raw, usage } = await deps.extractor.extract(text, controller.signal));
  } catch (e) {
    const err = e instanceof ExtractorError ? e : new ExtractorError(controller.signal.aborted ? 'timeout' : 'unavailable');
    Object.assign(entry, { tokensIn: err.usage.inputTokens, tokensOut: err.usage.outputTokens, providerLatencyMs: deps.now() - providerStart });
    return providerFailure(err.kind === 'unavailable' ? 'ai_unavailable' : err.kind);
  } finally {
    clearTimeout(timer);
  }
  Object.assign(entry, {
    providerLatencyMs: deps.now() - providerStart, tokensIn: usage.inputTokens, tokensOut: usage.outputTokens,
    estimatedCostUsd: estimateCostUsd(deps.extractor.model, usage.inputTokens, usage.outputTokens),
  });

  const parsed = RawExtractionSchema.safeParse(raw);
  if (!parsed.success) return providerFailure('invalid_output');
  const validated = validateExtraction(parsed.data, text, deps.refs);
  await deps.cache.set(key, toCache(validated.fields, validated.extraFeatures)).catch(() => undefined);
  return success(text, validated, 'llm');
}
