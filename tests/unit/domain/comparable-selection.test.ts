import { describe, it, expect } from 'vitest';
import { selectComparables, matchesLevel, levelSpecs } from '@/domain/analysis/comparable-selection';
import { makeDeal, makeListing } from '../../helpers/deal';

const AS_OF = '2026-12-02';
const KNOWN = new Set(['קריית שרת', 'נאות רחל']);
const opts = { indexAvailable: true, knownNeighborhoods: KNOWN };

describe('matchesLevel', () => {
  const l1 = levelSpecs(true)[0];
  it('applies tolerances, window and the future-deal rule', () => {
    const listing = makeListing();
    expect(matchesLevel(makeDeal({ rooms: 4.5, sizeSqm: 120 }), listing, l1, AS_OF)).toBe(true);
    expect(matchesLevel(makeDeal({ rooms: 5 }), listing, l1, AS_OF)).toBe(false);
    expect(matchesLevel(makeDeal({ sizeSqm: 121 }), listing, l1, AS_OF)).toBe(false);
    expect(matchesLevel(makeDeal({ dealDate: '2024-12-01' }), listing, l1, AS_OF)).toBe(false);
    expect(matchesLevel(makeDeal({ dealDate: '2026-12-03' }), listing, l1, AS_OF)).toBe(false);
  });
  it('null rooms: listing without rooms skips the filter; deal without rooms fails when listing has rooms', () => {
    expect(matchesLevel(makeDeal({ rooms: null }), makeListing(), l1, AS_OF)).toBe(false);
    expect(matchesLevel(makeDeal({ rooms: 6 }), makeListing({ rooms: null }), l1, AS_OF)).toBe(true);
  });
});

describe('selectComparables', () => {
  it('stops at the first level with n ≥ 5 and records attempts', () => {
    const hood = Array.from({ length: 2 }, () => makeDeal());
    const city = Array.from({ length: 4 }, () => makeDeal({ neighborhood: 'נאות רחל' }));
    const s = selectComparables([...hood, ...city], makeListing(), AS_OF, opts);
    expect(s.attempts).toEqual([
      { level: 1, status: 'evaluated', n: 2 }, { level: 2, status: 'evaluated', n: 2 }, { level: 3, status: 'evaluated', n: 6 },
    ]);
    expect(s.chosen.level).toBe(3);
    expect(s.comparables).toHaveLength(6);
    expect(s.context.map((d) => d.id).sort()).toEqual(hood.map((d) => d.id).sort());
  });
  it('falls back to L5 (widest) when no level reaches 5', () => {
    const s = selectComparables([makeDeal()], makeListing(), AS_OF, opts);
    expect(s.chosen.level).toBe(5);
    expect(s.attempts.at(-1)).toEqual({ level: 5, status: 'evaluated', n: 1 });
  });
  it('skips neighborhood levels with a reason', () => {
    expect(selectComparables([], makeListing({ neighborhood: null }), AS_OF, opts).attempts.slice(0, 2))
      .toEqual([{ level: 1, status: 'skipped', reason: 'NO_NEIGHBORHOOD' }, { level: 2, status: 'skipped', reason: 'NO_NEIGHBORHOOD' }]);
    expect(selectComparables([], makeListing({ neighborhood: 'לא קיימת' }), AS_OF, opts).attempts[0])
      .toEqual({ level: 1, status: 'skipped', reason: 'NEIGHBORHOOD_NOT_IN_DATA' });
  });
  it('no-index mode skips all-history levels and limits L5 to 24 months', () => {
    const old = makeDeal({ neighborhood: 'נאות רחל', dealDate: '2022-01-15' });
    const s = selectComparables([old], makeListing(), AS_OF, { ...opts, indexAvailable: false });
    expect(s.attempts.filter((a) => a.status === 'skipped').map((a) => a.level)).toEqual([2, 4]);
    expect(s.comparables).toHaveLength(0);
  });
  it('sorts by date desc then id and never duplicates', () => {
    const a = makeDeal({ dealDate: '2026-01-01' }); const b = makeDeal({ dealDate: '2026-02-01' });
    const s = selectComparables([a, b, a], makeListing(), AS_OF, opts);
    expect(s.comparables.map((d) => d.id)).toEqual([b.id, a.id]);
  });
});
