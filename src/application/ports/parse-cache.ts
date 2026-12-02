import type { ListingField, Span } from '@/domain/listing/fields';

export interface CachedParse {
  fields: Record<ListingField, { value: unknown; span: Span | null }>;
  extraFeatures: Span[];
}
export interface ParseCache {
  get(key: string): Promise<CachedParse | null>;
  set(key: string, value: CachedParse): Promise<void>;
}
