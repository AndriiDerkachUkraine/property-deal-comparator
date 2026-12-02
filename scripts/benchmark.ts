import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { BENCH, type BenchListing } from '../tests/benchmark/listings';
import { RawExtractionSchema } from '@/application/parse/extraction-schema';
import { estimateCostUsd } from '@/application/parse/pricing';
import type { ListingExtractor } from '@/application/ports/listing-extractor';
import { validateExtraction } from '@/domain/listing/evidence-validation';
import { LISTING_FIELDS } from '@/domain/listing/fields';
import { normalizeListingText } from '@/domain/listing/normalize-text';
import { createAnthropicExtractor } from '@/infrastructure/llm/anthropic-extractor';
import { createOpenAIExtractor } from '@/infrastructure/llm/openai-extractor';
import { PROMPT_VERSION } from '@/infrastructure/llm/prompt';
import cityAliases from '../data/reference/city-aliases.json';

const canonical = (field: string, v: unknown) =>
  field === 'city' && typeof v === 'string' ? (cityAliases as Record<string, string>)[normalizeListingText(v)] ?? v
    : typeof v === 'string' ? normalizeListingText(v) : v;
const eq = (field: string, a: unknown, b: unknown) => JSON.stringify(canonical(field, a)) === JSON.stringify(canonical(field, b));
const OUT = 'docs/benchmark.md';
const pct = (n: number, d: number) => (d ? `${((100 * n) / d).toFixed(1)}%` : '—');
const quantile = (xs: number[], q: number) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : 0; };

async function runModel(extractor: ListingExtractor, set: BenchListing[]) {
  const m = { fields: 0, raw: 0, validated: 0, acceptedWrong: 0, hallucinated: 0, falseRejected: 0, schemaOk: 0, latencies: [] as number[], cost: 0, tokensIn: 0, tokensOut: 0, errors: 0, details: [] as string[] };
  for (const item of set) {
    const text = normalizeListingText(item.text);
    const started = Date.now();
    try {
      const { raw, usage } = await extractor.extract(text, AbortSignal.timeout(15000));
      m.latencies.push(Date.now() - started);
      m.cost += estimateCostUsd(extractor.model, usage.inputTokens, usage.outputTokens) ?? 0;
      m.tokensIn += usage.inputTokens ?? 0; m.tokensOut += usage.outputTokens ?? 0;
      const parsed = RawExtractionSchema.safeParse(raw);
      if (!parsed.success) { m.errors++; m.details.push(`${item.id}: schema error`); continue; }
      m.schemaOk++;
      const v = validateExtraction(parsed.data, text, { cityAliases });
      for (const f of LISTING_FIELDS) {
        const gold = item.gold[f]; const rawV = parsed.data[f].value; const out = v.fields[f];
        m.fields++;
        if (eq(f, rawV, gold)) m.raw++;
        if (eq(f, out.value, gold)) m.validated++;
        if (out.status === 'extracted' && !eq(f, out.value, gold)) {
          m.acceptedWrong++; if (gold === null) m.hallucinated++;
          m.details.push(`${item.id}.${f}: accepted ${JSON.stringify(out.value)}, gold ${JSON.stringify(gold)}`);
        }
        if (gold !== null && eq(f, rawV, gold) && out.status === 'unknown') { m.falseRejected++; m.details.push(`${item.id}.${f}: false rejection of ${JSON.stringify(gold)}`); }
      }
    } catch (e) { m.errors++; m.latencies.push(Date.now() - started); m.details.push(`${item.id}: ${String(e)}`); }
  }
  return m;
}

async function main() {
  const models: ListingExtractor[] = [];
  if (process.env.ANTHROPIC_API_KEY) models.push(createAnthropicExtractor({ apiKey: process.env.ANTHROPIC_API_KEY, model: 'claude-haiku-5-5' }));
  if (process.env.OPENAI_API_KEY) models.push(createOpenAIExtractor({ apiKey: process.env.OPENAI_API_KEY, model: 'gpt-5.4-mini' }));
  if (!models.length) throw new Error('no API keys in env');
  const rows: string[] = [];
  const details: string[] = [];
  for (const split of ['dev', 'holdout'] as const) {
    const set = BENCH.filter((b) => b.split === split);
    for (const ex of models) {
      const m = await runModel(ex, set);
      rows.push(`| ${split} (${set.length}) | ${ex.model} | ${pct(m.raw, m.fields)} | ${pct(m.validated, m.fields)} | **${m.acceptedWrong}** | ${m.hallucinated} | ${m.falseRejected} | ${m.schemaOk}/${set.length} | ${quantile(m.latencies, 0.5)} / ${quantile(m.latencies, 0.95)} ms | ${Math.round(m.tokensIn / set.length)} / ${Math.round(m.tokensOut / set.length)} | $${(m.cost / set.length).toFixed(6)} | ${m.errors} |`);
      details.push(`### ${split} · ${ex.model}`, '', ...(m.details.length ? m.details.map((d) => `- ${d}`) : ['- no issues']), '');
      console.log(rows.at(-1));
    }
  }
  const KEEP = '## Run history';
  const previous = existsSync(OUT) ? readFileSync(OUT, 'utf8') : '';
  const kept = previous.includes(KEEP) ? previous.slice(previous.indexOf(KEEP)) : '';
  writeFileSync(OUT, [
    '# Extraction benchmark', '',
    `Prompt version \`${PROMPT_VERSION}\` · ${new Date().toISOString().slice(0, 10)} · 15 synthetic Hebrew listings (AI-authored, author-reviewed), 10 dev / 5 held-out.`, '',
    'Headline metric: **accepted incorrect values** — wrong values that passed validation and reach the user for confirmation.', '',
    '| Split | Model | Raw accuracy | Validated accuracy | Accepted incorrect | Hallucinated | False rejections | Schema OK | Latency p50 / p95 | Tokens in / out (avg) | Cost / extraction | Errors |',
    '|---|---|---:|---:|---:|---:|---:|---:|---|---|---:|---:|', ...rows, '',
    'Latency percentiles on 5–10 calls are a small experiment, not an SLA. Selection order: accepted incorrect → validated accuracy → cost → latency.', '',
    '## Per-field issues', '', ...details,
    ...(kept ? [kept.trimEnd(), ''] : []),
  ].join('\n'));
}

main().catch((e) => { console.error(e); process.exit(1); });
