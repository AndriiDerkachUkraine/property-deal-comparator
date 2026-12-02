import { normalizeListingText } from './normalize-text';

export function canonicalNeighborhood(raw: string | null, aliases: Readonly<Record<string, string>>): string | null {
  if (raw === null) return null;
  const n = normalizeListingText(raw);
  if (n === '') return null;
  return aliases[n] ?? n;
}
