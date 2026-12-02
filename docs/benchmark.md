# Extraction benchmark

Prompt version `p2` · 2026-12-02 · 15 synthetic Hebrew listings (AI-authored, author-reviewed), 10 dev / 5 held-out.

Headline metric: **accepted incorrect values** — wrong values that passed validation and reach the user for confirmation.

| Split | Model | Raw accuracy | Validated accuracy | Accepted incorrect | Hallucinated | False rejections | Schema OK | Latency p50 / p95 | Tokens in / out (avg) | Cost / extraction | Errors |
|---|---|---:|---:|---:|---:|---:|---:|---|---|---:|---:|
| dev (10) | claude-haiku-5-5 | 98.6% | 99.3% | **0** | 0 | 0 | 10/10 | 2658 / 3170 ms | 3155 / 381 | $0.000506 | 0 |
| dev (10) | gpt-5.4-mini | 98.6% | 98.6% | **0** | 0 | 1 | 10/10 | 2448 / 2609 ms | 1157 / 233 | $0.001915 | 0 |
| holdout (5) | claude-haiku-5-5 | 100.0% | 100.0% | **0** | 0 | 0 | 5/5 | 2669 / 2822 ms | 3151 / 375 | $0.000503 | 0 |
| holdout (5) | gpt-5.4-mini | 100.0% | 100.0% | **0** | 0 | 0 | 5/5 | 2183 / 2444 ms | 1155 / 225 | $0.001879 | 0 |

Latency percentiles on 5–10 calls are a small experiment, not an SLA. Selection order: accepted incorrect → validated accuracy → cost → latency.

## Per-field issues

### dev · claude-haiku-5-5

- no issues

### dev · gpt-5.4-mini

- B06.totalFloors: false rejection of 15

### holdout · claude-haiku-5-5

- no issues

### holdout · gpt-5.4-mini

- no issues

## Run history

**Run 1 (same prompt p2, validator before the fixes below)** — both models: 1 accepted incorrect, 2 false rejections on dev, the *same three fields* for both, so the cause was the validator, not the models:

- B03 `3.2 מ' ₪` — the validator never read `מ'` as "million" (it can mean meters) → correct price rejected. Fix: `מ'` means million only directly before a currency mark.
- B06 `2 מרפסות` — only the singular «מרפסת» was a balcony keyword → correct `true` rejected. Fix: plural added (also to the size exclusion words).
- B10 `3 חדרים (בטאבו רשומה כ-4 חדרים)` — two different room counts, the model picked 3 and the validator accepted it. Fix: two different room counts in the text → unknown (same rule as two prices); «חדרי שינה» (bedrooms) no longer counts as rooms.

Fixes were made using the **dev** split only; the held-out split was not used for tuning. In run 1 Haiku also returned one wrong value on the held-out split that the validator rejected (a safe miss); it did not reproduce in run 2 — model output is not fully deterministic.

**Run 2** = the table above.

## Decision

**Claude Haiku 5.5** (`LLM_PROVIDER=anthropic`, `LLM_MODEL=claude-haiku-5-5`).

1. Accepted incorrect: tie (0 / 0).
2. Validated accuracy: Haiku 99.3% vs 98.6% on dev, 100% / 100% on held-out — Haiku, by one field. With 15 listings this is a weak signal, so step 3 also matters.
3. Cost: Haiku $0.00051 vs $0.00192 per extraction (3.8× cheaper) — Haiku.
4. Latency: GPT-5.4 mini slightly faster at p50 (≈2.3 s vs ≈2.7 s); both well under the 8 s timeout.

Switching is a config change (two env vars); the OpenAI adapter stays and is covered by the same benchmark.
