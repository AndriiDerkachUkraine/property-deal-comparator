# AI log

How I worked: Claude Code for the design dialogue, data checks and implementation (TDD, plan-driven), with a parallel second opinion from ChatGPT on parts of the design. Every number in the design was re-checked against the CSV or an official page; every implementation step was verified by tests or by running the app.

Format: date · tool · what I asked · what the AI proposed · what was wrong · how it was caught · what changed.

Who caught it matters: entries 1, 2 and 4 were caught by me; the others were caught by verification steps I required in the workflow (data simulations, reading the bundled docs, byte-level checks, screenshots of the running app), executed by the AI itself.

## 1. "Always recompute price per m²" — headline case
2026-12-02 · Claude Code · data-cleaning policy · **AI proposed:** always recompute ppsqm from price / size and ignore the CSV column. · **Wrong:** that silently trusts price and size. 26 deals have price, size and ppsqm that contradict each other by 4–35%, and which field is corrupted cannot be known. · **Caught:** I asked the AI to justify its proposed 100,000 ₪ cut-off for D100317; checking that one row led to scanning all rows. · **Changed:** a deal is usable only if its three price fields agree within 1 ₪; the arbitrary threshold was dropped; 484 usable deals instead of 509.

## 2. "Deal prices are usually lower than asking prices"
2026-12-02 · Claude Code · result wording · **AI proposed** the sentence as a cautious disclaimer. · **Wrong:** the CSV has no asking prices, so the claim is general knowledge, not data. · **Caught** by me on review. · **Changed:** "asking and deal prices may differ; the data cannot determine the gap".

## 3. Reliability downgrade for city-level comparables
2026-12-02 · Claude Code · evidence rules · **AI proposed** downgrading reliability whenever comparables are not from the listing's neighborhood. · **Wrong:** a simulation on the CSV showed neighborhood levels never reach 5 deals in this sample, so the rule would remove almost every verdict. · **Caught** by the AI's own simulation of the cascade over all deals, run before the design was finalized. · **Changed:** rule dropped; the search scope is shown next to the number instead.

## 4. Asking Madlan "who is the target user?"
2026-12-02 · Claude Code · how to handle missing information · **AI proposed** sending this as a clarifying question. · **Wrong:** the brief says deciding what "useful" means is part of the evaluation. · **Caught** by me re-reading the brief. · **Changed:** decided and documented instead (a buyer checking a listing).

## 5. `temperature: 0`
2026-12-02 · Claude Code · LLM call design · **Wrong:** Claude Haiku 5.5 rejects non-default sampling parameters (HTTP 400). · **Caught** by the AI while checking the provider docs during the cost research. · **Changed:** no sampling parameters; determinism comes from the schema and the validator.

## 6. Symmetric context window in evidence validation
2026-12-02 · Claude Code · validator design · **AI's spec said** "evidence ± 20 characters". · **Wrong:** in «95 מ"ר, מרפסת 20 מ"ר» the word «מרפסת» after the correct value would reject the correct size. · **Caught** by the AI while writing the implementation plan. · **Changed:** exclusion words are checked only before the evidence (Hebrew qualifiers precede numbers).

## 7. A test that passed vacuously
2026-12-02 · Claude Code · implementation (CSV parser) · **AI did:** replaced an invisible BOM character with the escape `\uFEFF` using `sed`. · **Wrong:** GNU sed treats `\u` as "uppercase the next letter", so both the code and the test ended up with the literal text `FEFF`; the test still passed because both sides had the same wrong string. · **Caught:** the AI dumped the bytes of the line instead of trusting the green test. · **Changed:** rewritten with a Node script; the test now really checks a BOM.

## 8. `export const runtime = 'nodejs'` in route handlers
2026-12-02 · Claude Code · implementation plan (written from general Next.js knowledge) · **Wrong:** the scaffolded Next.js 16.5 enables Cache Components, where the `runtime` export must be removed even for `'nodejs'`. · **Caught** by the AI reading the docs bundled in `node_modules/next/dist/docs` (the create-next-app scaffold warns that this Next.js version differs from training data). · **Changed:** no `runtime` export; Node.js is the default.

## 9. "±0.5" rendered as "0.5±"
2026-12-02 · Claude Code · Hebrew/RTL formatting · **Wrong:** the `±` sign is bidi-neutral and was outside the left-to-right isolate, so RTL text moved it to the other side of the number; unit tests didn't cover it. · **Caught** by the AI reviewing a full-page screenshot of the running app. · **Changed:** `formatTolerance()` keeps the sign inside the isolate; a test pins it.

## 10. Output schema rejected by the provider on the first real call
2026-12-02 · Claude Code · LLM adapter design · **AI designed** every field as `{value: nullable, evidence: nullable}` and passed that Zod schema to Anthropic structured outputs. · **Wrong:** Anthropic accepts at most 16 union-typed parameters; 14 fields × 2 nullables = 28, so every request failed with HTTP 400. Unit tests were green because they use fake adapters; the app degraded correctly (503 → manual form), which hid the cause — the log only said `ai_unavailable`. · **Caught** by the live smoke check (the AI called the adapter directly to read the provider error). · **Changed:** a separate wire schema where only `value` is nullable and `""` means "no evidence", converted by one pure `fromWire()` function at the adapter boundary; a unit test pins the union count ≤ 16. Prompt/schema versions bumped (they are part of the cache key).

## 11. Validator rejected correct values in common Hebrew forms
2026-12-02 · Claude Code · evidence validator · **AI wrote** rules that did not cover `3.2 מ' ₪` (million), the plural «מרפסות», or a listing stating two different room counts. · **Wrong:** two correct values were rejected and one ambiguous value was accepted — for *both* models, which showed the problem was in our validator. · **Caught** by the benchmark's per-field report. · **Changed:** three general rules (`מ'` = million only before a currency mark; plural balconies; two different room counts → unknown), each with a test; tuned on the dev split only.
