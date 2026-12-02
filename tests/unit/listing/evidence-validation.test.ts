import { describe, it, expect } from 'vitest';
import { validateExtraction, type RawExtraction } from '@/domain/listing/evidence-validation';
import { normalizeListingText } from '@/domain/listing/normalize-text';
import { makeRaw } from '../../helpers/raw';
import cityAliases from '../../../data/reference/city-aliases.json';

const refs = { cityAliases };
const run = (text: string, patch: Partial<RawExtraction>) => validateExtraction(makeRaw(patch), normalizeListingText(text), refs);

describe('validateExtraction', () => {
  it('accepts a value whose evidence is verbatim and returns its span', () => {
    const text = 'דירת 4 חד\' 95 מ"ר';
    const v = run(text, { rooms: { value: 4, evidence: '4 חד\'' } });
    expect(v.fields.rooms).toEqual({ value: 4, status: 'extracted', span: [5, 10] });
  });
  it('rejects evidence that is not in the text', () => {
    expect(run('דירת 4 חדרים', { rooms: { value: 5, evidence: '5 חדרים' } }).fields.rooms.status).toBe('unknown');
  });
  it('rejects a balcony area returned as the apartment size, keeps the real size', () => {
    const text = '95 מ"ר, מרפסת 20 מ"ר';
    expect(run(text, { sizeSqm: { value: 20, evidence: '20 מ"ר' } }).fields.sizeSqm.status).toBe('unknown');
    expect(run(text, { sizeSqm: { value: 95, evidence: '95 מ"ר' } }).fields.sizeSqm.status).toBe('extracted');
  });
  it('separates floor and total floors', () => {
    const v = run('קומה 3 מתוך 8', { floor: { value: 3, evidence: 'קומה 3 מתוך 8' }, totalFloors: { value: 8, evidence: 'קומה 3 מתוך 8' } });
    expect([v.fields.floor.value, v.fields.totalFloors.value]).toEqual([3, 8]);
    expect(run('קומה 3 מתוך 8', { floor: { value: 8, evidence: 'קומה 3 מתוך 8' } }).fields.floor.status).toBe('unknown');
  });
  it('booleans: negation → false, modality → null, absent keyword → unknown', () => {
    expect(run('ללא מעלית', { hasElevator: { value: false, evidence: 'מעלית' } }).fields.hasElevator.value).toBe(false);
    expect(run('ללא מעלית', { hasElevator: { value: true, evidence: 'מעלית' } }).fields.hasElevator.status).toBe('unknown');
    expect(run('אפשרות למעלית', { hasElevator: { value: true, evidence: 'מעלית' } }).fields.hasElevator.status).toBe('unknown');
    expect(run('יש חניה', { hasElevator: { value: true, evidence: 'חניה' } }).fields.hasElevator.status).toBe('unknown');
  });
  it('categorical: evidence must map to the returned value', () => {
    expect(run('דירה בתל אביב', { city: { value: 'רמת גן', evidence: 'תל אביב' } }).fields.city.status).toBe('unknown');
    expect(run('ראשל"צ, 4 חד\'', { city: { value: 'ראשל"צ', evidence: 'ראשל"צ' } }).fields.city).toMatchObject({ value: 'ראשון לציון', status: 'extracted' });
    expect(run('פנטהאוז מרהיב', { propertyType: { value: 'פנטהאוז', evidence: 'פנטהאוז' } }).fields.propertyType.value).toBe('פנטהאוז');
  });
  it('price: millions, per-m² prices and two different prices', () => {
    expect(run('מחיר 3.9 מיליון ₪', { askingPrice: { value: 3900000, evidence: '3.9 מיליון ₪' } }).fields.askingPrice.status).toBe('extracted');
    expect(run('25,000 ₪ למ"ר', { askingPrice: { value: 25000, evidence: '25,000 ₪' } }).fields.askingPrice.status).toBe('unknown');
    expect(run('3.65 מיליון (ירד מ-3.9 מיליון)', { askingPrice: { value: 3650000, evidence: '3.65 מיליון' } }).fields.askingPrice.status).toBe('unknown');
  });
  it('year built ignores renovation years', () => {
    expect(run('שופצה ב-2021', { yearBuilt: { value: 2021, evidence: '2021' } }).fields.yearBuilt.status).toBe('unknown');
    expect(run('נבנה ב-1995', { yearBuilt: { value: 1995, evidence: 'נבנה ב-1995' } }).fields.yearBuilt.value).toBe(1995);
  });
  it('extra features: verbatim, deduplicated, capped', () => {
    const v = run('נוף לים ומחסן', { extraFeatures: [{ evidence: 'נוף לים' }, { evidence: 'נוף לים' }, { evidence: 'בריכה' }] });
    expect(v.extraFeatures).toEqual([{ span: [0, 7] }]);
  });
  it('accepts a price written as מ\' ₪', () => {
    const text = 'ת"א, 2.5 חד\' 55 מ"ר. 3.2 מ\' ₪';
    expect(run(text, { askingPrice: { value: 3200000, evidence: '3.2 מ\' ₪' } }).fields.askingPrice.value).toBe(3200000);
  });
  it('plural balconies count as a balcony and as a size exclusion', () => {
    expect(run('2 מרפסות', { hasBalcony: { value: true, evidence: '2 מרפסות' } }).fields.hasBalcony.value).toBe(true);
    expect(run('95 מ"ר, 2 מרפסות 20 מ"ר', { sizeSqm: { value: 20, evidence: '20 מ"ר' } }).fields.sizeSqm.status).toBe('unknown');
  });
  it('rooms: two different room counts in the text → unknown; bedrooms are not rooms', () => {
    const conflict = 'דירת 3 חדרים (בטאבו רשומה כ-4 חדרים)';
    expect(run(conflict, { rooms: { value: 3, evidence: '3 חדרים' } }).fields.rooms.status).toBe('unknown');
    expect(run('דירת 4 חדרים, 3 חדרי שינה', { rooms: { value: 4, evidence: '4 חדרים' } }).fields.rooms.value).toBe(4);
    expect(run('דירת 4 חדרים, 3 חדרי שינה', { rooms: { value: 3, evidence: '3 חדרי שינה' } }).fields.rooms.status).toBe('unknown');
    expect(run('4 חדרים. סה"כ 4 חדרים', { rooms: { value: 4, evidence: '4 חדרים' } }).fields.rooms.value).toBe(4);
  });
  it('lists invalid fields for logging', () => {
    expect(run('דירה', { rooms: { value: 5, evidence: '5 חדרים' } }).invalidFields).toEqual(['rooms']);
  });
});
