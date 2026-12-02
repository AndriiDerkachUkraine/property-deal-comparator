import { ExtractorError } from '@/application/ports/listing-extractor';

export function toExtractorError(e: unknown, signal: AbortSignal, isSdkTimeout: boolean): ExtractorError {
  if (e instanceof ExtractorError) return e;
  return new ExtractorError(signal.aborted || isSdkTimeout ? 'timeout' : 'unavailable');
}
