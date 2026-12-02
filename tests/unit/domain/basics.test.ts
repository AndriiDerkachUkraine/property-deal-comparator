import { describe, it, expect } from 'vitest';
import { subtractMonths, todayInJerusalem } from '@/domain/dates';
import { median, priceStats } from '@/domain/analysis/price-statistics';
import { evidenceState } from '@/domain/analysis/evidence-policy';

describe('dates', () => {
  it('subtracts months clamping the day', () => {
    expect(subtractMonths('2026-12-02', 24)).toBe('2024-12-02');
    expect(subtractMonths('2026-03-31', 1)).toBe('2026-02-28');
    expect(subtractMonths('2026-01-15', 1)).toBe('2025-12-15');
  });
  it('gives today in Asia/Jerusalem', () => {
    expect(todayInJerusalem(new Date('2026-12-01T22:30:00Z'))).toBe('2026-12-02');
  });
});

describe('statistics', () => {
  it('median for odd and even counts without rounding', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(priceStats([10, 30, 20])).toEqual({ n: 3, median: 20, min: 10, max: 30 });
  });
});

describe('evidenceState thresholds', () => {
  it.each([[0, 'NO_COMPARABLES'], [1, 'DEALS_ONLY'], [2, 'DEALS_ONLY'], [3, 'MEDIAN_ONLY'], [4, 'MEDIAN_ONLY'],
    [5, 'COMPARISON_LOW_SAMPLE'], [9, 'COMPARISON_LOW_SAMPLE'], [10, 'COMPARISON']] as const)('n=%i → %s', (n, s) => {
    expect(evidenceState(n)).toBe(s);
  });
});
