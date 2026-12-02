import { describe, it, expect } from 'vitest';
import { parseAmount, parseRooms, parseBool, parseDealDate, parseIntOrNull, BuildError } from '@/infrastructure/data/pipeline/normalize';

describe('normalizers', () => {
  it('parses amounts with shekel sign and commas', () => {
    expect(parseAmount('₪12,144,000')).toBe(12144000);
    expect(parseAmount('4,331,000')).toBe(4331000);
    expect(parseAmount('0')).toBe(0);
    expect(parseAmount('')).toBeNull();
  });
  it('parses rooms with the Hebrew suffix', () => {
    expect(parseRooms('4 חדרים')).toBe(4);
    expect(parseRooms('5.5')).toBe(5.5);
    expect(parseRooms('')).toBeNull();
  });
  it('maps six boolean spellings and keeps empty as null', () => {
    for (const t of ['כן', 'yes', 'TRUE', '1']) expect(parseBool(t)).toBe(true);
    for (const f of ['לא', 'no', 'FALSE', '0']) expect(parseBool(f)).toBe(false);
    expect(parseBool('')).toBeNull();
    expect(() => parseBool('maybe')).toThrow(BuildError);
  });
  it('parses the three date formats and month-only dates', () => {
    expect(parseDealDate('2025-09-07')).toEqual({ date: '2025-09-07', precision: 'day' });
    expect(parseDealDate('17.07.2026')).toEqual({ date: '2026-07-17', precision: 'day' });
    expect(parseDealDate('15/06/2025')).toEqual({ date: '2025-06-15', precision: 'day' });
    expect(parseDealDate('Aug 2025')).toEqual({ date: '2025-08-15', precision: 'month' });
  });
  it('rejects non-existent calendar dates', () => {
    expect(() => parseDealDate('31.02.2025')).toThrow(BuildError);
    expect(() => parseDealDate('29.02.2025')).toThrow(BuildError);
    expect(() => parseDealDate('15.13.2025')).toThrow(BuildError);
    expect(parseDealDate('29.02.2024').date).toBe('2024-02-29');
  });
  it('parses integers or null', () => {
    expect(parseIntOrNull('12', 'floor')).toBe(12);
    expect(parseIntOrNull('', 'floor')).toBeNull();
    expect(() => parseIntOrNull('1.5', 'floor')).toThrow(BuildError);
  });
});
