import { LISTING_FIELDS } from '@/domain/listing/fields';
import type { RawExtraction } from '@/domain/listing/evidence-validation';

export function makeRaw(patch: Partial<RawExtraction> = {}): RawExtraction {
  const empty = Object.fromEntries(LISTING_FIELDS.map((f) => [f, { value: null, evidence: null }]));
  return { ...empty, extraFeatures: [], ...patch } as RawExtraction;
}
