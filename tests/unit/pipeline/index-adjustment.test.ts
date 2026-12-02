import { describe, it, expect } from 'vitest';
import { createAdjuster, type IndexSnapshot } from '@/infrastructure/data/pipeline/index-adjustment';
import snapshot from '../../../data/reference/cbs-dwelling-index-by-district.json';
import cityDistricts from '../../../data/reference/city-districts.json';

const tiny: IndexSnapshot = {
  source: 'test', retrievedAt: '2026-12-02', note: '',
  districts: { '1': { name: 'A', series: { '2026-01': 100, '2026-02': 110, '2026-03': 120 } } },
};

describe('createAdjuster', () => {
  it('scales to the reference month and uses factor 1 after it', () => {
    const a = createAdjuster(tiny, { X: '1' });
    expect(a.refMonth).toBe('2026-03');
    expect(a.factor('X', '2026-01')).toBeCloseTo(1.2, 12);
    expect(a.factor('X', '2026-03')).toBe(1);
    expect(a.factor('X', '2026-05')).toBe(1);
  });
  it('fails on unknown city or a missing month', () => {
    const a = createAdjuster(tiny, { X: '1' });
    expect(() => a.factor('Y', '2026-01')).toThrow(/district/);
    expect(() => a.factor('X', '2025-12')).toThrow(/missing/);
  });
  it('rejects gaps and mismatched last months', () => {
    const gap: IndexSnapshot = { ...tiny, districts: { '1': { name: 'A', series: { '2026-01': 1, '2026-03': 1 } } } };
    expect(() => createAdjuster(gap, {})).toThrow(/gap/);
    const mismatch: IndexSnapshot = { ...tiny, districts: { ...tiny.districts, '2': { name: 'B', series: { '2026-01': 1 } } } };
    expect(() => createAdjuster(mismatch, {})).toThrow(/reference month/);
  });
  it('real snapshot: every canonical city has a district, no gaps, same reference month', () => {
    const a = createAdjuster(snapshot as IndexSnapshot, cityDistricts);
    expect(a.refMonth >= '2026-07').toBe(true);
    for (const city of Object.keys(cityDistricts)) expect(a.factor(city, '2021-01')).toBeGreaterThan(1);
  });
});
