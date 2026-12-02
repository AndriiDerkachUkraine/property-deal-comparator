import { describe, it, expect } from 'vitest';
import { analyzeListing } from '@/domain/analysis/analysis-facts';
import type { Deal, ListingInput } from '@/domain/types';
import generated from '../../../data/generated/deals.json';

const deals = generated.deals as Deal[];
const AS_OF = '2026-12-02';

describe('invariants for every usable deal used as a listing', () => {
  for (const d of deals) {
    it(d.id, () => {
      const listing: ListingInput = { city: d.city, propertyType: d.propertyType, sizeSqm: d.sizeSqm, rooms: d.rooms, neighborhood: d.neighborhood,
        askingPrice: d.priceNis, floor: null, totalFloors: null, yearBuilt: null, condition: null, hasElevator: null, hasParking: null, hasBalcony: null, hasSafeRoom: null };
      const known = new Set(deals.filter((x) => x.city === d.city && x.neighborhood).map((x) => x.neighborhood!));
      const candidates = deals.filter((x) => x.city === d.city && x.propertyType === d.propertyType);
      const r = analyzeListing(listing, candidates, { asOfDate: AS_OF, indexAvailable: true, indexMonth: generated.indexMonth, knownNeighborhoods: known });
      const ids = r.comparables.map((c) => c.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(r.comparables.every((c) => c.city === d.city && c.propertyType === d.propertyType && c.dealDate <= AS_OF)).toBe(true);
      expect(r.facts.find((f) => f.code === 'SAMPLE')).toEqual({ code: 'SAMPLE', n: ids.length });
      expect(r.facts.some((f) => f.code === 'LISTING_VS_MEDIAN')).toBe(ids.length >= 5);
      const median = r.facts.find((f) => f.code === 'MEDIAN_PPSQM');
      const range = r.facts.find((f) => f.code === 'RANGE_PPSQM');
      if (median?.code === 'MEDIAN_PPSQM' && range?.code === 'RANGE_PPSQM') expect(range.min <= median.value && median.value <= range.max).toBe(true);
      for (const f of r.facts) if (f.code === 'FEATURE_DISTRIBUTION') expect(f.yes + f.no + f.unknown).toBe(ids.length);
      expect(JSON.stringify(r.facts)).not.toMatch(/NaN|Infinity/);
      for (const c of r.neighborhoodContext) expect(c.neighborhood).toBe(d.neighborhood);
    });
  }
});
