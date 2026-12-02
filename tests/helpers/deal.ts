import type { Deal, ListingInput } from '@/domain/types';

let seq = 0;
export function makeDeal(o: Partial<Deal> = {}): Deal {
  seq += 1;
  return {
    id: `T${String(seq).padStart(5, '0')}`, city: 'חולון', neighborhood: 'קריית שרת', propertyType: 'דירה', rooms: 4, sizeSqm: 100,
    floor: 2, totalFloors: 8, yearBuilt: 2000, condition: 'שמור', hasElevator: true, hasParking: null, hasBalcony: false, hasSafeRoom: true,
    dealDate: '2026-01-15', datePrecision: 'day', priceNis: 3_000_000, ppsqm: 30_000, ppsqmAdjusted: 31_000, source: 'רשות המסים', outlier: false,
    ...o,
  };
}

export function makeListing(o: Partial<ListingInput> = {}): ListingInput {
  return {
    city: 'חולון', propertyType: 'דירה', sizeSqm: 100, rooms: 4, neighborhood: 'קריית שרת', askingPrice: 3_300_000,
    floor: null, totalFloors: null, yearBuilt: null, condition: null, hasElevator: true, hasParking: null, hasBalcony: null, hasSafeRoom: null,
    ...o,
  };
}
