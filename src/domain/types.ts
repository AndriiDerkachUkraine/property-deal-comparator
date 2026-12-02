import type { ListingField, ListingValues } from './listing/fields';

export const PROPERTY_TYPES = ['דירה', 'פנטהאוז', 'דופלקס', 'דירת גג', 'דירת גן', 'בית פרטי'] as const;
export type PropertyType = (typeof PROPERTY_TYPES)[number];

export const CONDITIONS = ['חדש מקבלן', 'משופץ', 'שמור', 'במצב טוב', 'דורש שיפוץ'] as const;
export type Condition = (typeof CONDITIONS)[number];

export const SOURCES = ['רשות המסים', 'מתווך', 'בעל נכס'] as const;
export type Source = (typeof SOURCES)[number];

export type DatePrecision = 'day' | 'month';

export interface Deal {
  id: string;
  city: string;
  neighborhood: string | null;
  propertyType: PropertyType;
  rooms: number | null;
  sizeSqm: number;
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
  priceNis: number;
  ppsqm: number;
  ppsqmAdjusted: number | null;
  source: Source;
  outlier: boolean;
}

type Required = 'city' | 'propertyType' | 'sizeSqm';
export type ListingInput = Pick<ListingValues, Required> & { [K in Exclude<ListingField, Required>]: ListingValues[K] | null };
