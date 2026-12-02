export interface ExtractionUsage { inputTokens: number | null; outputTokens: number | null }
export type ExtractorErrorKind = 'timeout' | 'unavailable' | 'invalid_output';

export class ExtractorError extends Error {
  constructor(readonly kind: ExtractorErrorKind, readonly usage: ExtractionUsage = { inputTokens: null, outputTokens: null }) {
    super(kind);
  }
}

export interface ListingExtractor {
  readonly model: string;
  extract(normalizedText: string, signal: AbortSignal): Promise<{ raw: unknown; usage: ExtractionUsage }>;
}
