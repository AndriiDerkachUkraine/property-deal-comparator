import type { Deal, PropertyType } from '@/domain/types';

export interface DealRepository {
  findCandidates(city: string, propertyType: PropertyType): readonly Deal[];
  knownNeighborhoods(city: string): ReadonlySet<string>;
  knownCities(): readonly string[];
}
