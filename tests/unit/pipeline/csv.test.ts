import { describe, it, expect } from 'vitest';
import { parseCsv } from '@/infrastructure/data/pipeline/csv';

describe('parseCsv', () => {
  it('handles quoted fields with escaped quotes and commas', () => {
    const rows = parseCsv('a,b,c\n1,"x ""y"", z",3\n');
    expect(rows).toEqual([{ a: '1', b: 'x "y", z', c: '3' }]);
  });
  it('handles CRLF and a BOM, skips blank lines', () => {
    expect(parseCsv('\uFEFFa,b\r\n1,2\r\n\r\n')).toEqual([{ a: '1', b: '2' }]);
  });
  it('throws on a row with the wrong number of fields', () => {
    expect(() => parseCsv('a,b\n1\n')).toThrow(/expected 2 fields/);
  });
});
