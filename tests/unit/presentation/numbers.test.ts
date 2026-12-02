import { describe, it, expect } from 'vitest';
import { formatNis, formatPercentSigned, formatDealDate, formatMonth, formatTolerance, ltr, LRI, PDI } from '@/presentation/formatters/numbers';

const INVISIBLE = new RegExp(`[${String.fromCodePoint(0x2066)}-${String.fromCodePoint(0x2069)}${String.fromCodePoint(0x200e)}${String.fromCodePoint(0x200f)}${String.fromCodePoint(0xa0)}]`, 'g');
const strip = (s: string) => s.replace(INVISIBLE, ' ').replace(/\s+/g, ' ').trim();

describe('formatters', () => {
  it('wraps numbers in an LTR isolate so bidi cannot reorder them', () => {
    expect(LRI.codePointAt(0)).toBe(0x2066);
    expect(PDI.codePointAt(0)).toBe(0x2069);
    expect(ltr('-12%')).toBe(`${LRI}-12%${PDI}`);
    expect(formatPercentSigned(-0.12).startsWith(LRI)).toBe(true);
  });
  it('keeps the ± sign inside the isolate', () => {
    expect(formatTolerance(0.5)).toBe(`${LRI}±0.5${PDI}`);
    expect(formatTolerance(0.2 * 100, '%')).toBe(`${LRI}±20%${PDI}`);
  });
  it('signed percent', () => {
    expect(strip(formatPercentSigned(0.123))).toBe('+12%');
    expect(strip(formatPercentSigned(-0.05))).toBe('-5%');
  });
  it('shekels without decimals', () => {
    const s = strip(formatNis(4_150_000.4));
    expect(s).toContain('4,150,000');
    expect(s).toContain('₪');
  });
  it('dates respect precision', () => {
    expect(strip(formatDealDate('2025-08-15', 'month'))).toBe('08/2025');
    expect(strip(formatDealDate('2025-08-07', 'day'))).toBe('07/08/2025');
    expect(strip(formatMonth('2026-08'))).toBe('08/2026');
  });
});
