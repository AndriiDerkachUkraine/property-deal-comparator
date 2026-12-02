import { pad2 } from '@/domain/dates';

export interface IndexSnapshot {
  source: string;
  retrievedAt: string;
  note: string;
  districts: Record<string, { name: string; series: Record<string, number> }>;
}

const nextMonth = (ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${pad2(m + 1)}`;
};

export function createAdjuster(index: IndexSnapshot, cityDistricts: Readonly<Record<string, string>>) {
  let refMonth: string | null = null;
  for (const [code, d] of Object.entries(index.districts)) {
    const months = Object.keys(d.series).sort();
    for (let i = 1; i < months.length; i++) {
      if (months[i] !== nextMonth(months[i - 1])) throw new Error(`index gap in ${code} after ${months[i - 1]}`);
    }
    const last = months[months.length - 1];
    if (refMonth !== null && last !== refMonth) throw new Error(`reference month differs: ${code} ends ${last}, expected ${refMonth}`);
    refMonth = last;
  }
  if (refMonth === null) throw new Error('empty index snapshot');
  const ref = refMonth;
  return {
    refMonth: ref,
    factor(city: string, month: string): number {
      const code = cityDistricts[city];
      if (!code || !index.districts[code]) throw new Error(`no district for city ${city}`);
      if (month >= ref) return 1;
      const series = index.districts[code].series;
      const v = series[month];
      if (v === undefined) throw new Error(`index value missing: ${code} ${month}`);
      return series[ref] / v;
    },
  };
}
