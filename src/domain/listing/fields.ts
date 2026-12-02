import type { Condition, PropertyType } from '../types';

export const LISTING_FIELDS = ['city', 'neighborhood', 'propertyType', 'rooms', 'sizeSqm', 'askingPrice', 'floor', 'totalFloors',
  'yearBuilt', 'condition', 'hasElevator', 'hasParking', 'hasBalcony', 'hasSafeRoom'] as const;
export type ListingField = (typeof LISTING_FIELDS)[number];

export interface ListingValues {
  city: string; neighborhood: string; propertyType: PropertyType; rooms: number; sizeSqm: number; askingPrice: number;
  floor: number; totalFloors: number; yearBuilt: number; condition: Condition;
  hasElevator: boolean; hasParking: boolean; hasBalcony: boolean; hasSafeRoom: boolean;
}
export type Span = [number, number];
export interface ValidatedField<T> { value: T | null; status: 'extracted' | 'unknown'; span?: Span }
export type ValidatedFields = { [K in ListingField]: ValidatedField<ListingValues[K]> };
