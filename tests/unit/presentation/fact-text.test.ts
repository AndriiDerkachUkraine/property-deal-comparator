import { describe, it, expect } from 'vitest';
import { describeResult } from '@/presentation/formatters/fact-text';
import { analyzeListing } from '@/domain/analysis/analysis-facts';
import { makeDeal, makeListing } from '../../helpers/deal';

const ctx = { asOfDate: '2026-12-02', indexAvailable: true, indexMonth: '2026-08', knownNeighborhoods: new Set(['קריית שרת']) };
const meta = { asOfDate: ctx.asOfDate, datasetVersion: 'v', indexMonth: '2026-08' };
const FORBIDDEN = /זול|יקר|משתלם|הוגן|מציאה|כדאי/;
const BIDI = new RegExp(`[${String.fromCodePoint(0x2066)}-${String.fromCodePoint(0x2069)}${String.fromCodePoint(0x200e)}${String.fromCodePoint(0x200f)}]`, 'g');

describe('describeResult', () => {
  it('states the comparison with n next to the number and no evaluative words', () => {
    const deals = Array.from({ length: 6 }, (_, i) => makeDeal({ neighborhood: 'אחרת', ppsqmAdjusted: 30_000 + i * 500 }));
    const t = describeResult({ ...analyzeListing(makeListing(), deals, ctx), meta }, 'חולון');
    expect(t.headline).toMatch(/לחציון של .*6.* עסקאות/);
    expect(t.nearNumber.join(' ')).toMatch(/מדגם קטן/);
    expect(t.nearNumber.join(' ')).toMatch(/מותאמים למדד/);
    expect(JSON.stringify(t)).not.toMatch(FORBIDDEN);
  });
  it('explains insufficient data without a percentage', () => {
    const t = describeResult({ ...analyzeListing(makeListing(), [makeDeal()], ctx), meta }, 'חולון');
    expect(t.headline).toMatch(/מעט מדי/);
    expect(t.headline).not.toMatch(/%/);
  });
  it('uses the singular for exactly one deal (no "1 עסקאות")', () => {
    const t = describeResult({ ...analyzeListing(makeListing(), [makeDeal()], ctx), meta }, 'חולון');
    const all = JSON.stringify(t).replace(BIDI, '');
    expect(all).not.toMatch(/(^|\D)1 עסקאות/);
    expect(t.headline).toMatch(/נמצאה רק עסקה אחת דומה/);
    expect(t.nearNumber[0]).toMatch(/^על בסיס עסקה אחת דומה:/);
    expect(t.ladder.some((l) => /עסקה אחת/.test(l))).toBe(true);
  });
  it('renders the cascade ladder with skip reasons and the mandatory footer', () => {
    const t = describeResult({ ...analyzeListing(makeListing({ neighborhood: null }), [], ctx), meta }, 'חולון');
    expect(t.ladder[0]).toMatch(/לא צוינה שכונה/);
    expect(t.footer.join(' ')).toMatch(/מחיר מבוקש ומחיר עסקה בפועל עשויים להיות שונים/);
  });
});
