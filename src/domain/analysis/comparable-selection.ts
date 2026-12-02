import type { Deal, ListingInput } from '../types';
import { subtractMonths } from '../dates';
import { MIN_FOR_COMPARISON } from './evidence-policy';

export type SearchLevel = 1 | 2 | 3 | 4 | 5;
export type SkipReason = 'NO_NEIGHBORHOOD' | 'NEIGHBORHOOD_NOT_IN_DATA' | 'NO_INDEX';
export interface LevelSpec { level: SearchLevel; scope: 'neighborhood' | 'city'; roomsTol: number; sizeTol: number; window: '24m' | 'all' }
export type SearchAttempt =
  | { level: SearchLevel; status: 'evaluated'; n: number }
  | { level: SearchLevel; status: 'skipped'; reason: SkipReason };

export const WINDOW_MONTHS = 24;
const EPS = 1e-9;

const WITH_INDEX: readonly LevelSpec[] = [
  { level: 1, scope: 'neighborhood', roomsTol: 0.5, sizeTol: 0.2, window: '24m' },
  { level: 2, scope: 'neighborhood', roomsTol: 0.5, sizeTol: 0.2, window: 'all' },
  { level: 3, scope: 'city', roomsTol: 0.5, sizeTol: 0.2, window: '24m' },
  { level: 4, scope: 'city', roomsTol: 0.5, sizeTol: 0.2, window: 'all' },
  { level: 5, scope: 'city', roomsTol: 1, sizeTol: 0.3, window: 'all' },
];

export function levelSpecs(indexAvailable: boolean): readonly LevelSpec[] {
  return indexAvailable ? WITH_INDEX : WITH_INDEX.map((s) => (s.level === 5 ? { ...s, window: '24m' as const } : s));
}

export function matchesLevel(deal: Deal, listing: ListingInput, spec: LevelSpec, asOfDate: string): boolean {
  if (deal.city !== listing.city || deal.propertyType !== listing.propertyType) return false;
  if (deal.dealDate > asOfDate) return false;
  if (spec.window === '24m' && deal.dealDate < subtractMonths(asOfDate, WINDOW_MONTHS)) return false;
  if (spec.scope === 'neighborhood' && deal.neighborhood !== listing.neighborhood) return false;
  if (listing.rooms !== null && (deal.rooms === null || Math.abs(deal.rooms - listing.rooms) > spec.roomsTol + EPS)) return false;
  return Math.abs(deal.sizeSqm - listing.sizeSqm) / listing.sizeSqm <= spec.sizeTol + EPS;
}

const byDateDescThenId = (a: Deal, b: Deal) => b.dealDate.localeCompare(a.dealDate) || a.id.localeCompare(b.id);

export interface SelectionOptions { indexAvailable: boolean; knownNeighborhoods: ReadonlySet<string> }
export interface Selection { attempts: SearchAttempt[]; chosen: LevelSpec; comparables: Deal[]; context: Deal[] }

export function selectComparables(candidates: readonly Deal[], listing: ListingInput, asOfDate: string, opts: SelectionOptions): Selection {
  const specs = levelSpecs(opts.indexAvailable);
  const neighborhoodSkip: SkipReason | null =
    listing.neighborhood === null ? 'NO_NEIGHBORHOOD' : opts.knownNeighborhoods.has(listing.neighborhood) ? null : 'NEIGHBORHOOD_NOT_IN_DATA';
  const unique = [...new Map(candidates.map((d) => [d.id, d])).values()];
  const attempts: SearchAttempt[] = [];
  let chosen: { spec: LevelSpec; deals: Deal[] } | null = null;
  let widest: { spec: LevelSpec; deals: Deal[] } | null = null;

  for (const spec of specs) {
    const skip = spec.scope === 'neighborhood' && neighborhoodSkip ? neighborhoodSkip : !opts.indexAvailable && spec.window === 'all' ? 'NO_INDEX' : null;
    if (skip) { attempts.push({ level: spec.level, status: 'skipped', reason: skip }); continue; }
    const deals = unique.filter((d) => matchesLevel(d, listing, spec, asOfDate));
    attempts.push({ level: spec.level, status: 'evaluated', n: deals.length });
    widest = { spec, deals };
    if (deals.length >= MIN_FOR_COMPARISON) { chosen = { spec, deals }; break; }
  }
  const result = chosen ?? widest!;
  const contextSpec = specs[opts.indexAvailable ? 1 : 0];
  const context = neighborhoodSkip ? [] : unique.filter((d) => matchesLevel(d, listing, contextSpec, asOfDate));
  return { attempts, chosen: result.spec, comparables: [...result.deals].sort(byDateDescThenId), context: context.sort(byDateDescThenId) };
}
