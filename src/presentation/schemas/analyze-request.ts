import { z } from 'zod';
import { CONDITIONS, PROPERTY_TYPES } from '@/domain/types';

const nullableBool = z.boolean().nullable();

export const AnalyzeRequestSchema = z.object({
  city: z.string().min(1),
  propertyType: z.enum(PROPERTY_TYPES),
  sizeSqm: z.number().positive().max(1000),
  rooms: z.number().min(1).max(12).refine((v) => Number.isInteger(v * 2), 'rooms must be a multiple of 0.5').nullable(),
  neighborhood: z.string().trim().min(1).nullable(),
  askingPrice: z.number().positive().finite().nullable(),
  floor: z.number().int().nullable(),
  totalFloors: z.number().int().positive().nullable(),
  yearBuilt: z.number().int().min(1800).max(2100).nullable(),
  condition: z.enum(CONDITIONS).nullable(),
  hasElevator: nullableBool, hasParking: nullableBool, hasBalcony: nullableBool, hasSafeRoom: nullableBool,
});
export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>;
