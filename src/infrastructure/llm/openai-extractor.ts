import OpenAI from 'openai';
import { zodTextFormat } from 'openai/helpers/zod';
import { ExtractorError, type ListingExtractor } from '@/application/ports/listing-extractor';
import { WireExtractionSchema, fromWire } from '@/application/parse/extraction-schema';
import { MAX_OUTPUT_TOKENS, SYSTEM_PROMPT, userMessage } from './prompt';
import { toExtractorError } from './provider-error';

const REASONING_EFFORT = 'none' as const;

export function createOpenAIExtractor(opts: { apiKey: string; model: string }): ListingExtractor {
  const client = new OpenAI({ apiKey: opts.apiKey, maxRetries: 0 });
  return {
    model: opts.model,
    async extract(text, signal) {
      try {
        const res = await client.responses.parse(
          {
            model: opts.model,
            instructions: SYSTEM_PROMPT,
            input: userMessage(text),
            max_output_tokens: MAX_OUTPUT_TOKENS,
            reasoning: { effort: REASONING_EFFORT },
            text: { format: zodTextFormat(WireExtractionSchema, 'listing_extraction') },
          },
          { signal },
        );
        const usage = { inputTokens: res.usage?.input_tokens ?? null, outputTokens: res.usage?.output_tokens ?? null };
        if (res.status !== 'completed' || res.output_parsed == null) throw new ExtractorError('invalid_output', usage);
        return { raw: fromWire(res.output_parsed), usage };
      } catch (e) {
        throw toExtractorError(e, signal, e instanceof OpenAI.APIUserAbortError || e instanceof OpenAI.APIConnectionTimeoutError);
      }
    },
  };
}
