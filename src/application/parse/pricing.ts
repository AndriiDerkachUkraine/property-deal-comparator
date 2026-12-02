export const MODEL_PRICES_PER_MTOK: Record<string, { input: number; output: number }> = {
  'claude-haiku-5-5': { input: 0.1, output: 0.5 },
  'gpt-5.4-mini': { input: 0.75, output: 4.5 },
};

export function estimateCostUsd(model: string, inputTokens: number | null, outputTokens: number | null): number | null {
  const p = MODEL_PRICES_PER_MTOK[model];
  if (!p || inputTokens === null || outputTokens === null) return null;
  return (inputTokens * p.input + outputTokens * p.output) / 1_000_000;
}
