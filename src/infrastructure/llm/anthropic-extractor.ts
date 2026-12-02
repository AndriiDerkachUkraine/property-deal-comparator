import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { ExtractorError, type ListingExtractor } from '@/application/ports/listing-extractor';
import { WireExtractionSchema, fromWire } from '@/application/parse/extraction-schema';
import { MAX_OUTPUT_TOKENS, SYSTEM_PROMPT, userMessage } from './prompt';
import { toExtractorError } from './provider-error';

export function createAnthropicExtractor(opts: { apiKey: string; model: string }): ListingExtractor {
  const client = new Anthropic({ apiKey: opts.apiKey, maxRetries: 0 });
  return {
    model: opts.model,
    async extract(text, signal) {
      try {
        const res = await client.messages.parse(
          {
            model: opts.model,
            max_tokens: MAX_OUTPUT_TOKENS,
            thinking: { type: 'disabled' },
            system: SYSTEM_PROMPT,
            messages: [{ role: 'user', content: userMessage(text) }],
            output_config: { format: zodOutputFormat(WireExtractionSchema) },
          },
          { signal },
        );
        const usage = { inputTokens: res.usage.input_tokens, outputTokens: res.usage.output_tokens };
        if (res.stop_reason !== 'end_turn' || res.parsed_output == null) throw new ExtractorError('invalid_output', usage);
        return { raw: fromWire(res.parsed_output), usage };
      } catch (e) {
        throw toExtractorError(e, signal, e instanceof Anthropic.APIUserAbortError || e instanceof Anthropic.APIConnectionTimeoutError);
      }
    },
  };
}
