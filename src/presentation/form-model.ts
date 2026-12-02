import { LISTING_FIELDS, type ListingField } from '@/domain/listing/fields';
import { FEATURES } from '@/domain/analysis/analysis-facts';
import type { ParseResponse } from '@/application/use-cases/parse-listing';
import { AnalyzeRequestSchema, type AnalyzeRequest } from './schemas/analyze-request';

export type FormValues = Record<ListingField, string>;
export type FieldStatusUI = 'extracted' | 'manual' | 'unknown';
export const EMPTY_FORM = Object.fromEntries(LISTING_FIELDS.map((f) => [f, ''])) as FormValues;
export const UNKNOWN_STATUSES = Object.fromEntries(LISTING_FIELDS.map((f) => [f, 'unknown'])) as Record<ListingField, FieldStatusUI>;
const BOOL_FIELDS = new Set<ListingField>(FEATURES);
const NUM_FIELDS = new Set<ListingField>(['rooms', 'sizeSqm', 'askingPrice', 'floor', 'totalFloors', 'yearBuilt']);

export function formFromParse(p: ParseResponse) {
  const values = { ...EMPTY_FORM };
  const statuses = { ...UNKNOWN_STATUSES };
  const quotes: Partial<Record<ListingField, string>> = {};
  for (const f of LISTING_FIELDS) {
    const field = p.fields[f];
    if (field.status !== 'extracted' || field.value === null) continue;
    values[f] = typeof field.value === 'boolean' ? (field.value ? 'yes' : 'no') : String(field.value);
    statuses[f] = 'extracted';
    if (field.span) quotes[f] = p.normalizedText.slice(field.span[0], field.span[1]);
  }
  const extraQuotes = p.extraFeatures.map((e) => p.normalizedText.slice(e.span[0], e.span[1]));
  return { values, statuses, quotes, extraQuotes };
}

export function toAnalyzeRequest(v: FormValues): { ok: true; request: AnalyzeRequest } | { ok: false; errors: Partial<Record<ListingField, string>> } {
  const errors: Partial<Record<ListingField, string>> = {};
  const out: Record<string, unknown> = {};
  for (const f of LISTING_FIELDS) {
    const s = v[f].trim();
    if (BOOL_FIELDS.has(f)) out[f] = s === 'yes' ? true : s === 'no' ? false : null;
    else if (NUM_FIELDS.has(f)) {
      if (s === '') out[f] = null;
      else { const n = Number(s.replace(/[,₪\s]/g, '')); if (Number.isFinite(n)) out[f] = n; else errors[f] = 'מספר לא תקין'; }
    } else out[f] = s === '' ? null : s;
  }
  if (!out.city) errors.city = 'יש לבחור עיר';
  if (!out.propertyType) errors.propertyType = 'יש לבחור סוג נכס';
  if (out.sizeSqm === null && !errors.sizeSqm) errors.sizeSqm = 'יש להזין שטח';
  if (Object.keys(errors).length) return { ok: false, errors };
  const parsed = AnalyzeRequestSchema.safeParse(out);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) errors[issue.path[0] as ListingField] = 'ערך לא תקין';
    return { ok: false, errors };
  }
  return { ok: true, request: parsed.data };
}
