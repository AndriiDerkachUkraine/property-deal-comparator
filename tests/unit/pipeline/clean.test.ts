import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { runPipeline, type PipelineRefs } from '@/infrastructure/data/pipeline/clean';
import type { IndexSnapshot } from '@/infrastructure/data/pipeline/index-adjustment';
import cityAliases from '../../../data/reference/city-aliases.json';
import neighborhoodAliases from '../../../data/reference/neighborhood-aliases.json';
import cityDistricts from '../../../data/reference/city-districts.json';
import index from '../../../data/reference/cbs-dwelling-index-by-district.json';

const csv = readFileSync('data/raw/deals.csv', 'utf8');
const refs: PipelineRefs = { cityAliases, neighborhoodAliases, cityDistricts, index: index as IndexSnapshot };

function shuffledCsv(text: string, seed: number): string {
  const [header, ...lines] = text.trim().split(/\r?\n/);
  let s = seed;
  const rnd = () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  for (let i = lines.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [lines[i], lines[j]] = [lines[j], lines[i]]; }
  return [header, ...lines].join('\n') + '\n';
}

describe('runPipeline on the real CSV', () => {
  const { deals, report } = runPipeline(csv, refs);

  it('matches the golden report', () => {
    expect(report.totalRows).toBe(530);
    expect(report.exactDuplicateRowsRemoved).toBe(6);
    expect(report.conflicts).toHaveLength(4);
    expect(report.unresolvedConflicts).toEqual([]);
    expect(report.uniqueDeals).toBe(520);
    const byReason = (r: string) => report.excluded.filter((e) => e.reason === r).length;
    expect(byReason('MISSING_SIZE')).toBe(9);
    expect(byReason('NON_POSITIVE_PRICE')).toBe(1);
    expect(byReason('INCONSISTENT_PRICE_FIELDS')).toBe(26);
    expect(report.usable).toBe(484);
    expect(deals).toHaveLength(484);
    expect(report.cities).toBe(18);
    expect(report.outliers).toEqual(['D100001', 'D100137', 'D100160', 'D100193']);
  });

  it('resolves conflicting duplicates by internal consistency', () => {
    const kept = Object.fromEntries(report.conflicts.map((c) => [c.id, c.kept.source]));
    expect(kept).toEqual({ D100017: 'רשות המסים', D100032: 'בעל נכס', D100124: 'רשות המסים', D100303: 'בעל נכס' });
    expect(report.excluded.find((e) => e.id === 'D100317')?.reason).toBe('INCONSISTENT_PRICE_FIELDS');
  });

  it('computes ppsqm without rounding and adjusts every usable deal', () => {
    const d = deals.find((x) => x.id === 'D100479')!;
    expect(d.ppsqm).toBe(2101000 / 68);
    expect(deals.every((x) => x.ppsqmAdjusted !== null && Number.isFinite(x.ppsqmAdjusted) && x.ppsqmAdjusted > 0)).toBe(true);
  });

  it('is independent of row order and reproducible', () => {
    const a = JSON.stringify(runPipeline(shuffledCsv(csv, 7), refs));
    const b = JSON.stringify(runPipeline(shuffledCsv(csv, 99), refs));
    expect(a).toBe(JSON.stringify({ deals, report }));
    expect(b).toBe(a);
  });

  it('fails the build on an unknown city', () => {
    const bad = csv.replace('D100350,ראשון לציון', 'D100350,עיר לא קיימת');
    expect(() => runPipeline(bad, refs)).toThrow(/unknown city/);
  });
});
