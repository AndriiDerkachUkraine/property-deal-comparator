import { describe, it, expect } from 'vitest';
import { EMPTY_FORM, formFromParse, toAnalyzeRequest } from '@/presentation/form-model';
import { LISTING_FIELDS } from '@/domain/listing/fields';

describe('form model', () => {
  it('requires city, type and size', () => {
    const r = toAnalyzeRequest(EMPTY_FORM);
    expect(r.ok).toBe(false);
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(['city', 'propertyType', 'sizeSqm']);
  });
  it('converts strings, tri-state booleans and empty values', () => {
    const r = toAnalyzeRequest({ ...EMPTY_FORM, city: 'חולון', propertyType: 'דירה', sizeSqm: '100', askingPrice: '3,300,000', rooms: '4', hasElevator: 'no', hasParking: '' });
    expect(r.ok && r.request).toMatchObject({ city: 'חולון', sizeSqm: 100, askingPrice: 3300000, rooms: 4, hasElevator: false, hasParking: null, neighborhood: null });
  });
  it('rejects rooms that are not a multiple of 0.5', () => {
    const r = toAnalyzeRequest({ ...EMPTY_FORM, city: 'חולון', propertyType: 'דירה', sizeSqm: '100', rooms: '3.3' });
    expect(!r.ok && r.errors.rooms).toBeTruthy();
  });
  it('maps a parse response into values, statuses and quotes', () => {
    const text = 'דירת 4 חד\' בחולון';
    const fields = Object.fromEntries(LISTING_FIELDS.map((f) => [f, { value: null, status: 'unknown' }]));
    const m = formFromParse({ normalizedText: text, fields: { ...fields, rooms: { value: 4, status: 'extracted', span: [5, 10] } } as never, extraFeatures: [], source: 'llm' });
    expect(m.values.rooms).toBe('4');
    expect(m.statuses.rooms).toBe('extracted');
    expect(m.quotes.rooms).toBe('4 חד\'');
  });
});
