import { CONDITIONS, PROPERTY_TYPES, type Condition, type PropertyType } from '../types';
import { LISTING_FIELDS, type ListingField, type ListingValues, type Span, type ValidatedField, type ValidatedFields } from './fields';
import { numbersIn } from './hebrew-numbers';
import { normalizeListingText } from './normalize-text';

export interface Extracted<T> { value: T | null; evidence: string | null }
type RawValue<K extends ListingField> = K extends 'propertyType' | 'condition' ? string : ListingValues[K];
export type RawExtraction = { [K in ListingField]: Extracted<RawValue<K>> } & { extraFeatures: { evidence: string }[] };
export interface ValidationRefs { cityAliases: Readonly<Record<string, string>> }
export interface ValidatedExtraction { fields: ValidatedFields; extraFeatures: { span: Span }[]; invalidFields: ListingField[] }

export const PRECEDING_CHARS = 20;
export const FOLLOWING_CHARS = 10;
export const MAX_EXTRA_FEATURES = 10;
export const MAX_FEATURE_CHARS = 120;
const MIN_FULL_PRICE = 100_000;

const NEGATION = /ללא|אין|בלי|לא כולל/;
const MODALITY = /אפשרות|ניתן|מתוכנן|בתהליך|אופציה/;
const BALCONY = /מרפסת|מרפסות/;
const NOT_HOME_AREA = new RegExp(`${BALCONY.source}|גינה|מחסן`);
const FLOOR_PAIR = /(\d+)\s*(?:מתוך|\/)\s*(\d+)/;
const BOOL_KEYWORDS = { hasElevator: /מעלית/, hasParking: /חני/, hasBalcony: BALCONY, hasSafeRoom: /ממ"ד|ממד|מרחב מוגן/ } as const;
const TYPE_TERMS: [RegExp, PropertyType][] = [
  [/פנטהאוז|פנטהאוס/, 'פנטהאוז'], [/דופלקס/, 'דופלקס'], [/דירת גג/, 'דירת גג'], [/דירת גן/, 'דירת גן'],
  [/בית פרטי|קוטג'|צמוד קרקע|וילה/, 'בית פרטי'], [/דירה|דירת/, 'דירה'],
];
const CONDITION_TERMS: [RegExp, Condition][] = [
  [/מקבלן/, 'חדש מקבלן'], [/דורש שיפוץ|דורשת שיפוץ|לשיפוץ/, 'דורש שיפוץ'], [/משופץ|משופצת|שופצה|שופץ/, 'משופץ'],
  [/שמור|שמורה/, 'שמור'], [/מצב טוב/, 'במצב טוב'],
];

const same = (a: number, b: number) => Math.abs(a - b) < 1e-9;
const ROOMS = /(\d+(?:\.\d+)?)\s*חד(?:רים|ר(?!י)|(?!ר))/;

export function validateExtraction(raw: RawExtraction, text: string, refs: ValidationRefs): ValidatedExtraction {
  const fields = {} as Record<ListingField, ValidatedField<unknown>>;
  const invalidFields: ListingField[] = [];
  const aliases = Object.entries(refs.cityAliases).sort((a, b) => b[0].length - a[0].length);

  for (const field of LISTING_FIELDS) {
    const { value, evidence } = raw[field] as Extracted<unknown>;
    if (value === null || evidence === null) { fields[field] = { value: null, status: 'unknown' }; continue; }
    const ev = normalizeListingText(evidence);
    const start = ev === '' ? -1 : text.indexOf(ev);
    const accepted = start >= 0 ? check(field, value, ev, text, start) : undefined;
    if (accepted === undefined) { fields[field] = { value: null, status: 'unknown' }; invalidFields.push(field); continue; }
    fields[field] = { value: accepted, status: 'extracted', span: [start, start + ev.length] };
  }

  const seen = new Set<string>();
  const extraFeatures: { span: Span }[] = [];
  for (const f of raw.extraFeatures) {
    const ev = normalizeListingText(f.evidence);
    const i = ev ? text.indexOf(ev) : -1;
    if (i < 0 || ev.length > MAX_FEATURE_CHARS || seen.has(ev) || extraFeatures.length >= MAX_EXTRA_FEATURES) continue;
    seen.add(ev);
    extraFeatures.push({ span: [i, i + ev.length] });
  }
  return { fields: fields as ValidatedFields, extraFeatures, invalidFields };

  function check(field: ListingField, value: unknown, ev: string, full: string, start: number): unknown {
    const before = full.slice(Math.max(0, start - PRECEDING_CHARS), start) + ev;
    const after = ev + full.slice(start + ev.length, start + ev.length + FOLLOWING_CHARS);
    const num = typeof value === 'number' && Number.isFinite(value) ? value : null;
    const has = (re: RegExp, s = ev) => { const m = s.match(re); return m && num !== null && same(Number(m[1]), num) ? m : null; };

    switch (field) {
      case 'city': {
        const canonical = typeof value === 'string' ? refs.cityAliases[normalizeListingText(value)] : undefined;
        const inEvidence = new Set(aliases.filter(([alias]) => ev.includes(alias)).map(([, c]) => c));
        return canonical && inEvidence.size === 1 && inEvidence.has(canonical) ? canonical : undefined;
      }
      case 'neighborhood': {
        const v = typeof value === 'string' ? normalizeListingText(value) : '';
        return v && ev.includes(v) ? v : undefined;
      }
      case 'propertyType': {
        const term = TYPE_TERMS.find(([re]) => re.test(ev))?.[1];
        return term && term === value && (PROPERTY_TYPES as readonly string[]).includes(term) ? term : undefined;
      }
      case 'condition': {
        const term = CONDITION_TERMS.find(([re]) => re.test(ev))?.[1];
        return term && term === value && (CONDITIONS as readonly string[]).includes(term) ? term : undefined;
      }
      case 'rooms': {
        if (!has(ROOMS) || num === null || num <= 0) return undefined;
        const counts = new Set([...full.matchAll(new RegExp(ROOMS, 'g'))].map((m) => Number(m[1])));
        return counts.size === 1 ? num : undefined;
      }
      case 'sizeSqm':
        return has(/(\d+(?:\.\d+)?)\s*(?:מ"ר|מטר)/) && !NOT_HOME_AREA.test(before) ? num : undefined;
      case 'askingPrice': {
        if (num === null || !numbersIn(ev).some((n) => same(n, num))) return undefined;
        if (/למ"ר|למטר|לחודש/.test(after)) return undefined;
        const prices = new Set(numbersIn(full).filter((n) => n >= MIN_FULL_PRICE));
        return prices.size === 1 ? num : undefined;
      }
      case 'floor': {
        const pair = ev.match(FLOOR_PAIR);
        if (pair) return num !== null && same(Number(pair[1]), num) ? num : undefined;
        if (/קומת קרקע/.test(ev)) return num === 0 ? 0 : undefined;
        return has(/קומה\s*(\d+)/) ? num : undefined;
      }
      case 'totalFloors': {
        const pair = ev.match(FLOOR_PAIR);
        if (pair) return num !== null && same(Number(pair[2]), num) ? num : undefined;
        return has(/(\d+)\s*קומות/) ? num : undefined;
      }
      case 'yearBuilt':
        return has(/((?:19|20)\d{2})/) && !/שיפוץ|שופץ|שופצ/.test(before) ? num : undefined;
      case 'hasElevator': case 'hasParking': case 'hasBalcony': case 'hasSafeRoom': {
        if (typeof value !== 'boolean' || !BOOL_KEYWORDS[field].test(ev) || MODALITY.test(before)) return undefined;
        return NEGATION.test(before) === !value ? value : undefined;
      }
    }
  }
}
