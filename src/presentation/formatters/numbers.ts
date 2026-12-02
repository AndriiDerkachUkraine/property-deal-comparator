import type { DatePrecision } from '@/domain/types';

export const LRI = String.fromCodePoint(0x2066);
export const PDI = String.fromCodePoint(0x2069);
export const ltr = (s: string) => `${LRI}${s}${PDI}`;

const nis = new Intl.NumberFormat('he-IL', { style: 'currency', currency: 'ILS', maximumFractionDigits: 0 });
const signedPct = new Intl.NumberFormat('he-IL', { style: 'percent', signDisplay: 'exceptZero', maximumFractionDigits: 0 });
const plain = new Intl.NumberFormat('he-IL', { maximumFractionDigits: 1 });

export const formatNis = (v: number) => ltr(nis.format(Math.round(v)));
export const formatPpsqm = (v: number) => `${formatNis(v)} למ"ר`;
export const formatPercentSigned = (fraction: number) => ltr(signedPct.format(fraction));
export const formatNumber = (v: number) => ltr(plain.format(v));
export const formatTolerance = (v: number, suffix = '') => ltr(`±${plain.format(v)}${suffix}`);

export function formatDealDate(iso: string, precision: DatePrecision): string {
  const [y, m, d] = iso.split('-');
  return ltr(precision === 'month' ? `${m}/${y}` : `${d}/${m}/${y}`);
}

export const formatMonth = (ym: string) => formatDealDate(`${ym}-01`, 'month');
