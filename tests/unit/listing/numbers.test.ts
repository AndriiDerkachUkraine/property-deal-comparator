import { describe, it, expect } from 'vitest';
import { numbersIn } from '@/domain/listing/hebrew-numbers';
import { normalizeListingText } from '@/domain/listing/normalize-text';

describe('numbersIn', () => {
  it('reads plain, comma-grouped and decimal numbers', () => {
    expect(numbersIn('4 חד\' 95 מ"ר 3,900,000 ₪ 3.5')).toEqual([4, 95, 3900000, 3.5]);
  });
  it('scales millions and thousands', () => {
    expect(numbersIn('3.9 מיליון')).toEqual([3900000]);
    expect(numbersIn('3,750 אלף ₪')).toEqual([3750000]);
  });
  it("treats מ' as million only right before a currency mark (otherwise it may mean meters)", () => {
    expect(numbersIn("3.2 מ' ₪")).toEqual([3200000]);
    expect(numbersIn("3.2 מ' ש\"ח")).toEqual([3200000]);
    expect(numbersIn("3.2 מ'")).toEqual([3.2]);
    expect(numbersIn("גינה 40 מ' רבוע")).toEqual([40]);
  });
});

describe('normalizeListingText', () => {
  it('unifies gershayim/geresh and whitespace', () => {
    expect(normalizeListingText('ממ״ד  ו־3 חד׳\n')).toBe('ממ"ד ו־3 חד\'');
  });
});
