export function median(values: readonly number[]): number {
  if (values.length === 0) throw new Error('median of an empty set');
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export interface PriceStats { n: number; median: number; min: number; max: number }

export function priceStats(values: readonly number[]): PriceStats {
  return { n: values.length, median: median(values), min: Math.min(...values), max: Math.max(...values) };
}
