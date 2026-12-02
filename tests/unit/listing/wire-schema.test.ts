import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { RawExtractionSchema, WireExtractionSchema, fromWire } from '@/application/parse/extraction-schema';

function countUnions(node: unknown): number {
  if (!node || typeof node !== 'object') return 0;
  const n = node as Record<string, unknown>;
  const self = Array.isArray(n.anyOf) || Array.isArray(n.oneOf) || Array.isArray(n.type) ? 1 : 0;
  return self + Object.values(n).reduce<number>((s, v) => s + (Array.isArray(v) ? v.reduce<number>((a, x) => a + countUnions(x), 0) : countUnions(v)), 0);
}

describe('wire extraction schema', () => {
  it('stays within the Anthropic structured-output limit of 16 union parameters', () => {
    expect(countUnions(z.toJSONSchema(WireExtractionSchema))).toBeLessThanOrEqual(16);
    expect(countUnions(z.toJSONSchema(RawExtractionSchema))).toBeGreaterThan(16);
  });

  it('maps empty or blank evidence to null and keeps the internal contract', () => {
    const wire = WireExtractionSchema.parse({
      city: { value: 'חולון', evidence: 'בחולון' }, neighborhood: { value: null, evidence: '' },
      propertyType: { value: null, evidence: '  ' }, rooms: { value: 3, evidence: '3 חדרים' },
      sizeSqm: { value: null, evidence: '' }, askingPrice: { value: null, evidence: '' }, floor: { value: null, evidence: '' },
      totalFloors: { value: null, evidence: '' }, yearBuilt: { value: null, evidence: '' }, condition: { value: null, evidence: '' },
      hasElevator: { value: null, evidence: '' }, hasParking: { value: null, evidence: '' }, hasBalcony: { value: null, evidence: '' },
      hasSafeRoom: { value: null, evidence: '' }, extraFeatures: [{ evidence: 'מחסן' }, { evidence: ' ' }],
    });
    const raw = fromWire(wire);
    expect(RawExtractionSchema.safeParse(raw).success).toBe(true);
    expect(raw.city).toEqual({ value: 'חולון', evidence: 'בחולון' });
    expect(raw.neighborhood.evidence).toBeNull();
    expect(raw.propertyType.evidence).toBeNull();
    expect(raw.extraFeatures).toEqual([{ evidence: 'מחסן' }]);
  });
});
