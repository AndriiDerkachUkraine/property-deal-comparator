export const MAX_LISTING_CHARS = 2000;

export function normalizeListingText(text: string): string {
  return text
    .normalize('NFC')
    .replace(/[״“”„]/g, '"')
    .replace(/[׳‘’]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}
