import type { Deal, ListingInput } from '../types';
import { selectComparables, type SearchAttempt, type SearchLevel } from './comparable-selection';
import { evidenceState, MIN_FOR_COMPARISON, MIN_FOR_MEDIAN, type EvidenceState } from './evidence-policy';
import { priceStats } from './price-statistics';

export const FEATURES = ['hasElevator', 'hasParking', 'hasBalcony', 'hasSafeRoom'] as const;
export type Feature = (typeof FEATURES)[number];
export type AnalysisMode = 'LISTING_COMPARISON' | 'HISTORICAL_OVERVIEW';

export type Fact =
  | { code: 'SEARCH_LEVEL'; level: SearchLevel; scope: 'neighborhood' | 'city'; window: '24m' | 'all'; roomsTol: number; sizeTol: number; attempts: SearchAttempt[] }
  | { code: 'SAMPLE'; n: number }
  | { code: 'MEDIAN_PPSQM'; adjusted: boolean; value: number; indexMonth?: string }
  | { code: 'RANGE_PPSQM'; min: number; max: number }
  | { code: 'LISTING_PPSQM'; value: number }
  | { code: 'LISTING_VS_MEDIAN'; diffPct: number; rangePosition: 'below' | 'within' | 'above' }
  | { code: 'FEATURE_DISTRIBUTION'; feature: Feature; listingValue: boolean | null; yes: number; no: number; unknown: number }
  | { code: 'OUTLIERS_PRESENT'; dealIds: string[] }
  | { code: 'ROOMS_FILTER_SKIPPED' } | { code: 'NEIGHBORHOOD_NOT_PROVIDED' } | { code: 'NEIGHBORHOOD_NOT_IN_DATA' } | { code: 'NO_INDEX_ADJUSTMENT' }
  | { code: 'ASKING_VS_DEAL_PRICE' } | { code: 'FEATURES_NOT_PRICED' };

export interface AnalysisContext { asOfDate: string; indexAvailable: boolean; indexMonth: string | null; knownNeighborhoods: ReadonlySet<string> }
export interface AnalysisResult { mode: AnalysisMode; state: EvidenceState; facts: Fact[]; comparables: Deal[]; neighborhoodContext: Deal[] }

function basis(d: Deal, adjusted: boolean): number {
  if (!adjusted) return d.ppsqm;
  if (d.ppsqmAdjusted === null) throw new Error(`deal ${d.id} has no adjusted price`);
  return d.ppsqmAdjusted;
}

export function analyzeListing(listing: ListingInput, candidates: readonly Deal[], ctx: AnalysisContext): AnalysisResult {
  const sel = selectComparables(candidates, listing, ctx.asOfDate, ctx);
  const n = sel.comparables.length;
  const mode: AnalysisMode = listing.askingPrice !== null ? 'LISTING_COMPARISON' : 'HISTORICAL_OVERVIEW';
  const facts: Fact[] = [
    { code: 'SEARCH_LEVEL', level: sel.chosen.level, scope: sel.chosen.scope, window: sel.chosen.window, roomsTol: sel.chosen.roomsTol, sizeTol: sel.chosen.sizeTol, attempts: sel.attempts },
    { code: 'SAMPLE', n },
  ];
  const listingPpsqm = listing.askingPrice !== null ? listing.askingPrice / listing.sizeSqm : null;
  if (listingPpsqm !== null) facts.push({ code: 'LISTING_PPSQM', value: listingPpsqm });

  if (n >= MIN_FOR_MEDIAN) {
    const st = priceStats(sel.comparables.map((d) => basis(d, ctx.indexAvailable)));
    facts.push(ctx.indexAvailable && ctx.indexMonth
      ? { code: 'MEDIAN_PPSQM', adjusted: true, value: st.median, indexMonth: ctx.indexMonth }
      : { code: 'MEDIAN_PPSQM', adjusted: false, value: st.median });
    if (n >= MIN_FOR_COMPARISON) {
      facts.push({ code: 'RANGE_PPSQM', min: st.min, max: st.max });
      if (listingPpsqm !== null) {
        const rangePosition = listingPpsqm < st.min ? 'below' : listingPpsqm > st.max ? 'above' : 'within';
        facts.push({ code: 'LISTING_VS_MEDIAN', diffPct: (listingPpsqm - st.median) / st.median, rangePosition });
      }
    }
  }
  if (n >= 1) {
    for (const feature of FEATURES) {
      const counts = { yes: 0, no: 0, unknown: 0 };
      for (const d of sel.comparables) counts[d[feature] === true ? 'yes' : d[feature] === false ? 'no' : 'unknown']++;
      facts.push({ code: 'FEATURE_DISTRIBUTION', feature, listingValue: listing[feature], ...counts });
    }
  }
  const outliers = sel.comparables.filter((d) => d.outlier).map((d) => d.id);
  if (outliers.length) facts.push({ code: 'OUTLIERS_PRESENT', dealIds: outliers });
  if (listing.rooms === null) facts.push({ code: 'ROOMS_FILTER_SKIPPED' });
  if (listing.neighborhood === null) facts.push({ code: 'NEIGHBORHOOD_NOT_PROVIDED' });
  else if (!ctx.knownNeighborhoods.has(listing.neighborhood)) facts.push({ code: 'NEIGHBORHOOD_NOT_IN_DATA' });
  if (!ctx.indexAvailable) facts.push({ code: 'NO_INDEX_ADJUSTMENT' });
  facts.push({ code: 'ASKING_VS_DEAL_PRICE' }, { code: 'FEATURES_NOT_PRICED' });
  return { mode, state: evidenceState(n), facts, comparables: sel.comparables, neighborhoodContext: sel.context };
}
