import { analyzeListing, type AnalysisResult } from '@/domain/analysis/analysis-facts';
import { canonicalNeighborhood } from '@/domain/listing/neighborhood';
import type { ListingInput } from '@/domain/types';
import type { DealRepository } from '../ports/deal-repository';

export interface AnalyzeDeps {
  repo: DealRepository;
  dataset: { datasetVersion: string; indexAvailable: boolean; indexMonth: string | null };
  neighborhoodAliases: Readonly<Record<string, string>>;
  asOfDate: string;
}
export type AnalyzeResponse = AnalysisResult & { meta: { asOfDate: string; datasetVersion: string; indexMonth: string | null } };

export function analyzeListingUseCase(input: ListingInput, deps: AnalyzeDeps): AnalyzeResponse {
  const listing = { ...input, neighborhood: canonicalNeighborhood(input.neighborhood, deps.neighborhoodAliases) };
  const result = analyzeListing(listing, deps.repo.findCandidates(listing.city, listing.propertyType), {
    asOfDate: deps.asOfDate, indexAvailable: deps.dataset.indexAvailable, indexMonth: deps.dataset.indexMonth,
    knownNeighborhoods: deps.repo.knownNeighborhoods(listing.city),
  });
  return { ...result, meta: { asOfDate: deps.asOfDate, datasetVersion: deps.dataset.datasetVersion, indexMonth: deps.dataset.indexMonth } };
}
