import { CONDITIONS, PROPERTY_TYPES, SOURCES, type Condition, type DatePrecision, type PropertyType, type Source } from '@/domain/types';
import { normalizeListingText } from '@/domain/listing/normalize-text';
import { canonicalNeighborhood } from '@/domain/listing/neighborhood';
import { daysInMonth, pad2 } from '@/domain/dates';

export class BuildError extends Error {}

const collapse = (s: string) => s.replace(/\s+/g, ' ').trim();

export function parseAmount(raw: string): number | null {
  const s = raw.replace(/[₪,\s]/g, '');
  if (s === '') return null;
  const n = Number(s);
  if (!Number.isFinite(n)) throw new BuildError(`bad number: ${raw}`);
  return n;
}

export function parseRooms(raw: string): number | null {
  const s = collapse(raw.replace('חדרים', ''));
  if (s === '') return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n <= 0) throw new BuildError(`bad rooms: ${raw}`);
  return n;
}

export function parseIntOrNull(raw: string, field: string): number | null {
  const s = collapse(raw);
  if (s === '') return null;
  if (!/^-?\d+$/.test(s)) throw new BuildError(`bad integer in ${field}: ${raw}`);
  return Number(s);
}

const TRUE = new Set(['כן', 'yes', 'TRUE', '1']);
const FALSE = new Set(['לא', 'no', 'FALSE', '0']);
export function parseBool(raw: string): boolean | null {
  const s = collapse(raw);
  if (s === '') return null;
  if (TRUE.has(s)) return true;
  if (FALSE.has(s)) return false;
  throw new BuildError(`bad boolean: ${raw}`);
}

const MONTHS: Record<string, number> = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };

export function parseDealDate(raw: string): { date: string; precision: DatePrecision } {
  const s = collapse(raw);
  let y: number, m: number, d: number;
  let precision: DatePrecision = 'day';
  let mm: RegExpMatchArray | null;
  if ((mm = s.match(/^(\d{4})-(\d{2})-(\d{2})$/))) [y, m, d] = [+mm[1], +mm[2], +mm[3]];
  else if ((mm = s.match(/^(\d{2})[./](\d{2})[./](\d{4})$/))) [y, m, d] = [+mm[3], +mm[2], +mm[1]];
  else if ((mm = s.match(/^([A-Z][a-z]{2}) (\d{4})$/)) && MONTHS[mm[1]]) { y = +mm[2]; m = MONTHS[mm[1]]; d = 15; precision = 'month'; }
  else throw new BuildError(`unparseable date: ${raw}`);
  if (d < 1 || d > daysInMonth(y, m)) throw new BuildError(`invalid date: ${raw}`);
  return { date: `${y}-${pad2(m)}-${pad2(d)}`, precision };
}

function oneOf<T extends string>(raw: string, allowed: readonly T[], field: string): T {
  const s = collapse(raw);
  if (!(allowed as readonly string[]).includes(s)) throw new BuildError(`unknown ${field}: ${raw}`);
  return s as T;
}

export interface NormalizedRow {
  id: string;
  city: string;
  neighborhood: string | null;
  propertyType: PropertyType;
  rooms: number | null;
  sizeSqm: number | null;
  floor: number | null;
  totalFloors: number | null;
  yearBuilt: number | null;
  condition: Condition | null;
  hasElevator: boolean | null;
  hasParking: boolean | null;
  hasBalcony: boolean | null;
  hasSafeRoom: boolean | null;
  dealDate: string;
  datePrecision: DatePrecision;
  priceNis: number | null;
  csvPpsqm: number | null;
  source: Source;
  rawKey: string;
}

export interface NormalizeRefs {
  cityAliases: Readonly<Record<string, string>>;
  neighborhoodAliases: Readonly<Record<string, string>>;
}

export function normalizeRow(raw: Record<string, string>, refs: NormalizeRefs): NormalizedRow {
  const city = refs.cityAliases[normalizeListingText(raw.city)];
  if (!city) throw new BuildError(`unknown city: "${raw.city}" (${raw.deal_id})`);
  const condition = collapse(raw.condition);
  const date = parseDealDate(raw.deal_date);
  return {
    id: collapse(raw.deal_id),
    city,
    neighborhood: canonicalNeighborhood(raw.neighborhood, refs.neighborhoodAliases),
    propertyType: oneOf(raw.property_type, PROPERTY_TYPES, 'property_type'),
    rooms: parseRooms(raw.rooms),
    sizeSqm: parseAmount(raw.size_sqm),
    floor: parseIntOrNull(raw.floor, 'floor'),
    totalFloors: parseIntOrNull(raw.total_floors, 'total_floors'),
    yearBuilt: parseIntOrNull(raw.year_built, 'year_built'),
    condition: condition === '' ? null : oneOf(condition, CONDITIONS, 'condition'),
    hasElevator: parseBool(raw.has_elevator),
    hasParking: parseBool(raw.has_parking),
    hasBalcony: parseBool(raw.has_balcony),
    hasSafeRoom: parseBool(raw.has_safe_room),
    dealDate: date.date,
    datePrecision: date.precision,
    priceNis: parseAmount(raw.price_nis),
    csvPpsqm: parseAmount(raw.price_per_sqm),
    source: oneOf(raw.source, SOURCES, 'source'),
    rawKey: JSON.stringify(raw),
  };
}
