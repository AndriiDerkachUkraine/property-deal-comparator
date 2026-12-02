import type { Deal } from '@/domain/types';
import { median } from '@/domain/analysis/price-statistics';
import { parseCsv } from './csv';
import { normalizeRow, type NormalizedRow, type NormalizeRefs } from './normalize';
import { createAdjuster, type IndexSnapshot } from './index-adjustment';

export const RULES_VERSION = 'cleaning-v1';
export const PRICE_TOLERANCE_NIS = 1;
const TAX_AUTHORITY = 'רשות המסים';

export type ExclusionReason = 'MISSING_SIZE' | 'NON_POSITIVE_PRICE' | 'INCONSISTENT_PRICE_FIELDS' | 'UNRESOLVED_DUPLICATE';

export interface PipelineRefs extends NormalizeRefs {
  cityDistricts: Readonly<Record<string, string>>;
  index: IndexSnapshot | null;
}

export interface CleaningReport {
  totalRows: number;
  exactDuplicateRowsRemoved: number;
  exactDuplicateIds: string[];
  conflicts: { id: string; rule: 'CONSISTENCY' | 'TAX_AUTHORITY'; kept: { source: string; priceNis: number | null }; dropped: { source: string; priceNis: number | null }[] }[];
  unresolvedConflicts: string[];
  uniqueDeals: number;
  excluded: { id: string; reason: ExclusionReason }[];
  usable: number;
  cities: number;
  outliers: string[];
  knownInconsistencies: { gardenAptHighFloor: string[]; newFromContractorOldBuilding: string[]; dealBeforeYearBuilt: string[] };
  indexAvailable: boolean;
  refMonth: string | null;
}

export function isPriceConsistent(r: Pick<NormalizedRow, 'priceNis' | 'sizeSqm' | 'csvPpsqm'>): boolean {
  const { priceNis: p, sizeSqm: s, csvPpsqm: pp } = r;
  return p !== null && s !== null && pp !== null && p > 0 && s > 0 && pp > 0 && Math.abs(p / s - pp) <= PRICE_TOLERANCE_NIS;
}

function exclusionReason(r: NormalizedRow): ExclusionReason | null {
  if (r.sizeSqm === null || !(r.sizeSqm > 0)) return 'MISSING_SIZE';
  if (r.priceNis === null || !(r.priceNis > 0)) return 'NON_POSITIVE_PRICE';
  if (!isPriceConsistent(r)) return 'INCONSISTENT_PRICE_FIELDS';
  return null;
}

const byId = <T extends { id: string }>(a: T, b: T) => a.id.localeCompare(b.id);

export function runPipeline(csvText: string, refs: PipelineRefs): { deals: Deal[]; report: CleaningReport } {
  const rows = parseCsv(csvText).map((r) => normalizeRow(r, refs));
  const groups = new Map<string, NormalizedRow[]>();
  for (const r of rows) { const g = groups.get(r.id); if (g) g.push(r); else groups.set(r.id, [r]); }

  const report: CleaningReport = {
    totalRows: rows.length, exactDuplicateRowsRemoved: 0, exactDuplicateIds: [], conflicts: [], unresolvedConflicts: [],
    uniqueDeals: groups.size, excluded: [], usable: 0, cities: 0, outliers: [],
    knownInconsistencies: { gardenAptHighFloor: [], newFromContractorOldBuilding: [], dealBeforeYearBuilt: [] },
    indexAvailable: refs.index !== null, refMonth: null,
  };

  const kept: NormalizedRow[] = [];
  for (const [id, group] of groups) {
    const variants = [...new Map(group.map((r) => [r.rawKey, r])).values()].sort((a, b) => a.rawKey.localeCompare(b.rawKey));
    if (group.length > variants.length) { report.exactDuplicateRowsRemoved += group.length - variants.length; report.exactDuplicateIds.push(id); }
    if (variants.length === 1) { kept.push(variants[0]); continue; }
    const consistent = variants.filter(isPriceConsistent);
    let winner: NormalizedRow | null = null;
    let rule: 'CONSISTENCY' | 'TAX_AUTHORITY' = 'CONSISTENCY';
    if (consistent.length === 1) winner = consistent[0];
    else {
      const tax = (consistent.length ? consistent : variants).filter((v) => v.source === TAX_AUTHORITY);
      if (tax.length === 1) { winner = tax[0]; rule = 'TAX_AUTHORITY'; }
    }
    if (!winner) { report.unresolvedConflicts.push(id); report.excluded.push({ id, reason: 'UNRESOLVED_DUPLICATE' }); continue; }
    kept.push(winner);
    report.conflicts.push({
      id, rule, kept: { source: winner.source, priceNis: winner.priceNis },
      dropped: variants.filter((v) => v !== winner).map((v) => ({ source: v.source, priceNis: v.priceNis })),
    });
  }

  const adjuster = refs.index ? createAdjuster(refs.index, refs.cityDistricts) : null;
  report.refMonth = adjuster?.refMonth ?? null;

  const usable: Deal[] = [];
  for (const r of kept) {
    const reason = exclusionReason(r);
    if (reason) { report.excluded.push({ id: r.id, reason }); continue; }
    const ppsqm = r.priceNis! / r.sizeSqm!;
    usable.push({
      id: r.id, city: r.city, neighborhood: r.neighborhood, propertyType: r.propertyType, rooms: r.rooms, sizeSqm: r.sizeSqm!,
      floor: r.floor, totalFloors: r.totalFloors, yearBuilt: r.yearBuilt, condition: r.condition,
      hasElevator: r.hasElevator, hasParking: r.hasParking, hasBalcony: r.hasBalcony, hasSafeRoom: r.hasSafeRoom,
      dealDate: r.dealDate, datePrecision: r.datePrecision, priceNis: r.priceNis!, ppsqm,
      ppsqmAdjusted: adjuster ? ppsqm * adjuster.factor(r.city, r.dealDate.slice(0, 7)) : null,
      source: r.source, outlier: false,
    });
  }

  const cityPrices = new Map<string, number[]>();
  for (const d of usable) { const ps = cityPrices.get(d.city); if (ps) ps.push(d.ppsqm); else cityPrices.set(d.city, [d.ppsqm]); }
  const cityMedian = new Map([...cityPrices].map(([city, ps]) => [city, median(ps)]));
  for (const d of usable) {
    const m = cityMedian.get(d.city)!;
    d.outlier = d.ppsqm > 2 * m || d.ppsqm < 0.5 * m;
  }

  for (const r of kept) {
    if (r.propertyType === 'דירת גן' && r.floor !== null && r.floor >= 3) report.knownInconsistencies.gardenAptHighFloor.push(r.id);
    if (r.condition === 'חדש מקבלן' && r.yearBuilt !== null && r.yearBuilt <= 1980) report.knownInconsistencies.newFromContractorOldBuilding.push(r.id);
    if (r.yearBuilt !== null && Number(r.dealDate.slice(0, 4)) < r.yearBuilt) report.knownInconsistencies.dealBeforeYearBuilt.push(r.id);
  }

  usable.sort(byId);
  report.excluded.sort(byId);
  report.conflicts.sort(byId);
  report.exactDuplicateIds.sort();
  report.unresolvedConflicts.sort();
  for (const k of Object.values(report.knownInconsistencies)) k.sort();
  report.usable = usable.length;
  report.cities = cityMedian.size;
  report.outliers = usable.filter((d) => d.outlier).map((d) => d.id);
  return { deals: usable, report };
}
