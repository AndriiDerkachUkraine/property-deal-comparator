import type { Deal, PropertyType } from '@/domain/types';
import type { DealRepository } from '@/application/ports/deal-repository';

export function createInMemoryDealRepository(deals: readonly Deal[]): DealRepository {
  const byKey = new Map<string, Deal[]>();
  const hoods = new Map<string, Set<string>>();
  for (const d of deals) {
    const k = `${d.city}|${d.propertyType}`;
    const list = byKey.get(k);
    if (list) list.push(d); else byKey.set(k, [d]);
    if (d.neighborhood) hoods.set(d.city, (hoods.get(d.city) ?? new Set()).add(d.neighborhood));
  }
  const cities = [...new Set(deals.map((d) => d.city))].sort();
  return {
    findCandidates: (city: string, type: PropertyType) => byKey.get(`${city}|${type}`) ?? [],
    knownNeighborhoods: (city: string) => hoods.get(city) ?? new Set(),
    knownCities: () => cities,
  };
}
