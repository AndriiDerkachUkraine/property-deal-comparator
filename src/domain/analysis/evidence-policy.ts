export type EvidenceState = 'NO_COMPARABLES' | 'DEALS_ONLY' | 'MEDIAN_ONLY' | 'COMPARISON_LOW_SAMPLE' | 'COMPARISON';

export const MIN_FOR_MEDIAN = 3;
export const MIN_FOR_COMPARISON = 5;
export const MIN_FOR_FULL_COMPARISON = 10;

export function evidenceState(n: number): EvidenceState {
  if (n === 0) return 'NO_COMPARABLES';
  if (n < MIN_FOR_MEDIAN) return 'DEALS_ONLY';
  if (n < MIN_FOR_COMPARISON) return 'MEDIAN_ONLY';
  if (n < MIN_FOR_FULL_COMPARISON) return 'COMPARISON_LOW_SAMPLE';
  return 'COMPARISON';
}
