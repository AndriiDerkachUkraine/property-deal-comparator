import { z } from 'zod';
import type { ListingField } from '@/domain/listing/fields';

const FIELD_TYPES = {
  city: z.string(), neighborhood: z.string(), propertyType: z.string(),
  rooms: z.number(), sizeSqm: z.number(), askingPrice: z.number(),
  floor: z.number(), totalFloors: z.number(), yearBuilt: z.number(), condition: z.string(),
  hasElevator: z.boolean(), hasParking: z.boolean(), hasBalcony: z.boolean(), hasSafeRoom: z.boolean(),
} satisfies Record<ListingField, z.ZodType>;
type FieldTypes = typeof FIELD_TYPES;

function extractionSchema<E extends z.ZodType>(evidence: () => E) {
  const fields = Object.fromEntries(
    Object.entries(FIELD_TYPES).map(([k, t]) => [k, z.object({ value: t.nullable(), evidence: evidence() })]),
  ) as { [K in keyof FieldTypes]: z.ZodObject<{ value: z.ZodNullable<FieldTypes[K]>; evidence: E }> };
  return z.object({ ...fields, extraFeatures: z.array(z.object({ evidence: z.string() })) });
}

export const RawExtractionSchema = extractionSchema(() => z.string().nullable());
export type RawExtractionOutput = z.infer<typeof RawExtractionSchema>;

export const WireExtractionSchema = extractionSchema(() => z.string());
export type WireExtraction = z.infer<typeof WireExtractionSchema>;

const nullIfBlank = (s: string) => (s.trim() === '' ? null : s);

export function fromWire(w: WireExtraction): RawExtractionOutput {
  const { extraFeatures, ...fields } = w;
  const out = Object.fromEntries(
    Object.entries(fields).map(([k, f]) => [k, { value: f.value, evidence: nullIfBlank(f.evidence) }]),
  ) as Omit<RawExtractionOutput, 'extraFeatures'>;
  return { ...out, extraFeatures: extraFeatures.filter((e) => e.evidence.trim() !== '') };
}
