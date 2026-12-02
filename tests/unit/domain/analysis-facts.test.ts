import { describe, it, expect } from 'vitest';
import { analyzeListing, type Fact } from '@/domain/analysis/analysis-facts';
import { makeDeal, makeListing } from '../../helpers/deal';

const ctx = { asOfDate: '2026-12-02', indexAvailable: true, indexMonth: '2026-08', knownNeighborhoods: new Set(['קריית שרת']) };
const codes = (f: Fact[]) => f.map((x) => x.code);
const deals = (n: number, ppsqm = 30_000) => Array.from({ length: n }, (_, i) => makeDeal({ ppsqmAdjusted: ppsqm + i * 1000 }));

describe('analyzeListing', () => {
  it('3–4 deals: median and listing ppsqm, no percentage', () => {
    const r = analyzeListing(makeListing(), deals(3), ctx);
    expect(r.state).toBe('MEDIAN_ONLY');
    expect(codes(r.facts)).toContain('MEDIAN_PPSQM');
    expect(codes(r.facts)).toContain('LISTING_PPSQM');
    expect(codes(r.facts)).not.toContain('LISTING_VS_MEDIAN');
    expect(codes(r.facts)).not.toContain('RANGE_PPSQM');
  });
  it('≥ 5 deals: range and signed difference from the median', () => {
    const r = analyzeListing(makeListing({ askingPrice: 3_300_000 }), deals(5), ctx);
    const vs = r.facts.find((f) => f.code === 'LISTING_VS_MEDIAN');
    expect(r.state).toBe('COMPARISON_LOW_SAMPLE');
    expect(vs).toEqual({ code: 'LISTING_VS_MEDIAN', diffPct: (33_000 - 32_000) / 32_000, rangePosition: 'within' });
  });
  it('no asking price → historical overview without comparison facts', () => {
    const r = analyzeListing(makeListing({ askingPrice: null }), deals(10), ctx);
    expect(r.mode).toBe('HISTORICAL_OVERVIEW');
    expect(codes(r.facts)).not.toContain('LISTING_VS_MEDIAN');
    expect(codes(r.facts)).not.toContain('LISTING_PPSQM');
  });
  it('feature distribution keeps unknowns', () => {
    const ds = [makeDeal({ hasSafeRoom: true }), makeDeal({ hasSafeRoom: false }), makeDeal({ hasSafeRoom: null })];
    const f = analyzeListing(makeListing({ hasSafeRoom: true }), ds, ctx).facts.find((x) => x.code === 'FEATURE_DISTRIBUTION' && x.feature === 'hasSafeRoom');
    expect(f).toEqual({ code: 'FEATURE_DISTRIBUTION', feature: 'hasSafeRoom', listingValue: true, yes: 1, no: 1, unknown: 1 });
  });
  it('always carries the mandatory limitation facts and flags missing inputs', () => {
    const r = analyzeListing(makeListing({ rooms: null, neighborhood: null }), [], { ...ctx, indexAvailable: false, indexMonth: null });
    expect(codes(r.facts)).toEqual(expect.arrayContaining(['ASKING_VS_DEAL_PRICE', 'FEATURES_NOT_PRICED', 'ROOMS_FILTER_SKIPPED', 'NEIGHBORHOOD_NOT_PROVIDED', 'NO_INDEX_ADJUSTMENT']));
    expect(r.state).toBe('NO_COMPARABLES');
  });
  it('uses nominal prices in no-index mode and never mixes', () => {
    const ds = deals(5).map((d) => ({ ...d, ppsqmAdjusted: null, ppsqm: 20_000 }));
    const m = analyzeListing(makeListing(), ds, { ...ctx, indexAvailable: false, indexMonth: null }).facts.find((f) => f.code === 'MEDIAN_PPSQM');
    expect(m).toEqual({ code: 'MEDIAN_PPSQM', adjusted: false, value: 20_000 });
  });
});
