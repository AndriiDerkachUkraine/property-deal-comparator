import { describe, it, expect } from 'vitest';
import { analyzeListingUseCase } from '@/application/use-cases/analyze-listing';
import { createInMemoryDealRepository } from '@/infrastructure/data/deal-repository';
import { dataset } from '@/infrastructure/data/dataset';
import neighborhoodAliases from '../../data/reference/neighborhood-aliases.json';
import { makeListing } from '../helpers/deal';

const deps = { repo: createInMemoryDealRepository(dataset.deals), dataset, neighborhoodAliases, asOfDate: '2026-12-02' };

describe('analyze use case on the real dataset', () => {
  it('example 1 (Petah Tikva, 4 rooms, 100 m²) reaches a low-sample comparison at city level', () => {
    const r = analyzeListingUseCase(makeListing({ city: 'פתח תקווה', neighborhood: 'כפר גנים', askingPrice: 4_150_000 }), deps);
    expect(r.state).toBe('COMPARISON_LOW_SAMPLE');
    expect(r.facts.find((f) => f.code === 'SEARCH_LEVEL')).toMatchObject({ level: 3 });
  });
  it('example 2 (Herzliya penthouse) yields no percentage comparison', () => {
    const r = analyzeListingUseCase(makeListing({ city: 'הרצליה', neighborhood: 'נוף ים', propertyType: 'פנטהאוז', rooms: 4.5, sizeSqm: 150, askingPrice: 9_800_000 }), deps);
    expect(['NO_COMPARABLES', 'DEALS_ONLY']).toContain(r.state);
    expect(r.facts.some((f) => f.code === 'LISTING_VS_MEDIAN')).toBe(false);
  });
  it('is deterministic for the same input, date and dataset', () => {
    const l = makeListing({ city: 'ראשון לציון', neighborhood: 'נחלת יהודה', askingPrice: null });
    expect(JSON.stringify(analyzeListingUseCase(l, deps))).toBe(JSON.stringify(analyzeListingUseCase(l, deps)));
  });
});
