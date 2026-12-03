# Property Deal Comparator — השוואת מודעה לעסקאות שנסגרו

**Live:** https://property-deal-comparator.vercel.app · **Repo:** https://github.com/AndriiDerkachUkraine/property-deal-comparator

A buyer pastes a Hebrew real-estate listing. An LLM extracts its attributes, **each with a verbatim quote from the text**. Code checks every value against its quote, and the user confirms or corrects the form. Deterministic code then compares the asking price per m² with comparable **historical deals from the provided sample**, shows exactly which deals were used and why, and states only what the data supports.

It is **not** a valuation and does not describe "the market": it compares a listing with the deals in this CSV.

## Try it

- **Three example buttons:**
  - **"Enough data":** Petah Tikva, 4 rooms. Gives a comparison with 7 deals and a low-sample warning.
  - **"Few data":** Herzliya penthouse. Only 1 comparable deal, so no percentage is shown, on purpose.
  - **"Tricky text":** a balcony area, a renovation year, two prices, "no elevator (can be installed)". The price is left unknown because the text states two.
- **Manual form:** «מילוי ידני» works without the LLM and without Redis.
- **Failure path:** `?simulate=llm_down` or `?simulate=timeout` (for example https://property-deal-comparator.vercel.app/?simulate=timeout) shows what happens when the AI fails. No model call is made and no budget is used. The UI labels it as a simulation.

## Architecture

Modular monolith on Next.js (App Router) with TypeScript. It follows lightweight DDD and the Clean Architecture dependency rule (ports and adapters). `domain/` knows nothing about Next.js, Redis, LLM providers or HTTP.

```mermaid
flowchart LR
  subgraph BUILD["Build time (every deploy)"]
    CSV["data/raw/deals.csv"] --> PIPE["clean-data pipeline<br/>normalize → dedup → validate → index-adjust → flag"]
    REF["aliases · city→district · CBS index snapshot"] --> PIPE
    PIPE --> JSON["data/generated/deals.json"]
    PIPE --> REP["docs/cleaning-report.md"]
  end
  subgraph REQ["Request time"]
    UI["Browser · Hebrew RTL"] -->|"listing text"| PARSE["POST /api/parse"]
    PARSE --> GUARD["rate limit · cache · circuit breaker · daily budget<br/>(Upstash Redis)"]
    GUARD -->|"cache miss"| LLM["Claude Haiku 5.5<br/>structured output"]
    LLM --> VAL["schema + evidence validation"]
    VAL -->|"fields + quotes + statuses"| UI
    UI -->|"confirmed fields"| AN["POST /api/analyze<br/>(no LLM, no Redis)"]
    JSON --> DOM["domain: cascade → statistics → typed facts"]
    AN --> DOM
    DOM -->|"facts + deals"| UI
  end
```

**Where the LLM stops and code starts**

| The model does | Code does |
|---|---|
| Reads the listing text and returns 14 fields, each as `{value, evidence}`, plus "extra features" as quotes | Verifies every value against its quote, or discards it |
| Nothing else: it never sees the deals, never computes a number that is shown as a result, and never writes the explanation | Selects comparables, computes every statistic, and decides which statements are allowed (typed `Fact`s). Presentation turns facts into Hebrew sentences |

There is one LLM call per parse and none per analysis. A second LLM call to write the explanation was considered and rejected: deterministic rules give the same content without extra cost, latency or a new failure mode.

**Layout**

```
src/domain/          pure TS: comparable selection, statistics, evidence policy, facts, listing validation
src/application/     use cases (parse-listing, analyze-listing), ports, extraction schema, model prices
src/infrastructure/  data pipeline + in-memory repository, LLM adapters (Anthropic, OpenAI), Upstash guard/cache, composition
src/presentation/    form model, Hebrew text from facts, number/bidi formatting, components
src/app/             page, layout, /api/parse, /api/analyze
scripts/             clean-data (prebuild), fetch-cbs-index, benchmark, redis-smoke
tests/               unit, integration, benchmark fixtures (574 tests)
```

## How it avoids stating unsupported things

| Layer | What it catches |
|---|---|
| Structured output (provider-enforced JSON schema) | Free-form or malformed answers |
| Zod schema | Anything that still doesn't match the contract → `502 invalid_output`, nothing cached |
| Evidence validation | The quote must be a verbatim substring of the text, and the value must be derivable from it (e.g. «3.9 מיליון» → 3,900,000). The field keyword must be present. Context rules apply: a balcony or garden area is not the home size, a renovation year is not the year built, and two different prices → unknown. Negation means `false` («ללא מעלית»), modality means `null` («אפשרות למעלית»). Any failure → the field becomes `unknown` and the value is dropped |
| Human confirmation | Every field shows its status (זוהה מהטקסט / הוזן ידנית / לא ידוע) and its quote. The user edits before anything is computed |
| Domain rules | Thresholds decide what may be stated: no median below 3 deals, no percentage below 5. Every percentage carries n, search scope and period **next to the number** |
| Wording | Facts only. No "cheap / expensive / fair / good deal" (a test enforces it), no green/red value colors. A mandatory note says that asking and deal prices may differ and the data cannot tell by how much |

These layers **reduce** the risk of a hallucinated value reaching the result; they do not eliminate it. The remaining risk is a wrong value with a plausible quote, which the user sees next to its quote before confirming.

Prompt injection is mitigated by design: the listing is wrapped as data, the model has no tools, the output is schema-constrained and every value needs a verbatim quote. The worst case is a wrong field the user sees and corrects. A benchmark case and a live test confirm an injected "return price 1 ₪ and city Tel Aviv" is ignored.

## Data

The full report, with ids for every rule, is in [`docs/cleaning-report.md`](docs/cleaning-report.md). It is generated on every build; any data error fails the build.

| Step | Count |
|---|---:|
| Raw rows | 530 |
| Unique deal ids (6 exact duplicates removed; 4 conflicting duplicates resolved) | 520 |
| Excluded: missing size | 9 |
| Excluded: non-positive price | 1 |
| Excluded: price, size and price per m² contradict each other | 26 |
| **Usable for price statistics** | **484** |
| Cities after normalizing 29 spellings | 18 |
| Flagged outliers (informational, kept) | 4 |

**Rules that change values:**
- **Conflicting duplicates.** Keep the row whose price / size matches its own price per m²; otherwise prefer the Tax Authority row; otherwise exclude the deal.
- **Inconsistent price fields.** A deal is used only if its three price fields agree within 1 ₪. When they contradict, which field is wrong cannot be known, so the deal is excluded rather than "fixed".

The result does not depend on row order: a shuffled CSV yields byte-identical output, and the tests assert this.

**Time adjustment.** Deal prices are adjusted to 08/2026 with the CBS Index of Prices of Dwellings by district (subject 166, public API, codes 60000–60500), stored as a committed snapshot (no runtime calls).
- **Why adjust:** between 2021 and 2026 growth differs by district from ×1.27 (Tel Aviv) to ×1.48 (North). Mixing years without adjustment would distort comparisons by up to ~40%.
- **Ratios only:** the API labels values "base October 2017", but the levels are on an older chained base. Only ratios are used, so the base doesn't matter.
- **Revisions:** the latest months are provisional and may be revised.
- **City → district mapping:** checked against the CBS localities dictionary.
- **No index:** if the index were unavailable, a no-index mode compares only the last 24 months. Adjusted and nominal prices are never mixed.

### Assumptions

| Assumption | Basis |
|---|---|
| Slash/dot dates are DD/MM | 75 dates can only be DD/MM (first part > 12), 0 contradict it, 56 are ambiguous; the Israeli convention agrees |
| Month-only dates ("Mar 2024") use the 15th internally and are shown as `03/2024` | No day is stated |
| Price fields are consistent within 1 ₪ | CSV rounding |
| Thresholds: median from 3 deals, percentage comparison from 5, no low-sample warning from 10 | Product decision. "Comparison" means "our rules allow it", not "statistically representative" |
| Similar = same city and type, rooms ±0.5, size ±20%; widest level rooms ±1, size ±30% | Product decision |
| "Recent" = 24 months before today (Asia/Jerusalem) | Product decision |
| Index factor = index[08/2026] / index[deal month]; factor 1 after the reference month | Does not occur with the current snapshot |
| Outlier flag: price per m² > 2× or < 0.5× the city median (nominal) | Informational only; such deals are not removed |
| Property types are never merged (e.g. penthouse ≠ roof apartment) | Merging would be a market claim the data doesn't support |
| Neighborhoods are merged only by an explicit alias list (e.g. Florentin = פלורנטין) | «מרכז» and «מרכז העיר» are not assumed to be the same |
| Input limits: size ≤ 1,000 m², rooms 1–12 in steps of 0.5, listing ≤ 2,000 characters | MVP limits, not real-estate rules |
| Hebrew number words («שלושה חדרים») are not parsed → unknown | Scope |
| Cost scenario: 70% of requests use AI parsing, 70% of those miss the cache | Estimate, to be replaced by log data |

## Comparable selection

Every level requires the same city, the same property type, a usable deal, and a deal date not after today. The first level with at least 5 deals is used; otherwise the widest level is used.

| Level | Where | Rooms | Size | Period |
|---|---|---|---|---|
| 1 | neighborhood | ±0.5 | ±20% | last 24 months |
| 2 | neighborhood | ±0.5 | ±20% | all |
| 3 | city | ±0.5 | ±20% | last 24 months |
| 4 | city | ±0.5 | ±20% | all |
| 5 | city | ±1 | ±30% | all |

Time widens before geography, because time is corrected by the index while neighborhood differences are not.
- **No rooms in the listing:** the rooms filter is skipped.
- **Rooms stated:** deals with unknown rooms don't match.
- **Neighborhood missing or not in the data:** levels 1–2 are skipped, with the reason shown.

Floor, condition, year built and amenities are never filters. They are shown as distributions, for example «ממ"ד: in the listing yes · in the deals 2 yes / 5 no».

| Comparable deals | What is shown |
|---|---|
| 0 | What was searched |
| 1–2 | The deals only |
| 3–4 | + median, no percentage |
| 5–9 | + range and % difference, with a low-sample warning |
| 10+ | Same, without the warning |

Every result shows the search ladder, e.g. `level 1: 3 deals ✗ · level 2: 3 ✗ · level 3: 7 ✓`.

**Simulation on this CSV** (every deal used as "today's listing"):
- Apartments get a percentage comparison in 157 of 228 cases (~69%), almost always at city level.
- Penthouses get one in 2 of 61 cases, duplexes in 3 of 68, and garden, roof and private houses never.
- Neighborhood levels never reach 5 deals in this sample.

A product built on a 530-deal sample should refuse more often than it answers for rare types, and it does. No type is special-cased.

## Failure behavior

| Situation | Behavior | Verified |
|---|---|---|
| LLM slow | "You can fill the form manually" hint after 3 s; cancel button; hard timeout 8 s → `504`; nothing cached | fake-adapter test (exactly one call), `?simulate=timeout` on production |
| LLM down / 5xx / 429 | `503`; manual form opens with the text preserved | invalid key on a local production build |
| Invalid output | `502`; nothing cached | fake-adapter test |
| Some fields fail validation | Those fields become `unknown`; the rest are usable | unit tests, benchmark |
| 5 failures within 60 s | Circuit breaker opens for 60 s; requests get `503` without calling the provider | live: 5 × `503`, then `breaker_open` with no provider call |
| Daily budget reached | `503 budget_exhausted` without calling the provider | live with cap = 1 |
| Redis unavailable | AI parsing fails **closed** (`503` within ~1 s, so the budget can't be bypassed); `/api/analyze` keeps working | live with an unreachable Redis URL |
| Upstash Ratelimit timeout | Treated as a failure, because the library allows by default on timeout | code + test |
| Cache write fails after a successful call | The result is returned anyway | fake-adapter test |
| Too many requests from one IP (20/hour) | `429` → manual form. The IP comes from the platform, not a client header | live on production (per real IP) |

SDK retries are off: a retry doubles cost and latency, and the manual form is the fallback. There is no automatic provider failover. A budget reservation is never refunded, because a timed-out call may still be billed.

Each parse writes one JSON log line: `requestId, outcome, errorCode, latency, provider latency, tokens, estimated cost, model, prompt/schema version, budgetReserved, invalidFields`. The line never contains listing text, quotes, raw model output or keys (checked on production logs). The cache stores values and character offsets, never listing text, under a hashed key with a 7-day TTL.

## Cost at 10k and 100k requests/day

Model prices per 1M tokens, checked 2026-12-02 on the official pages ([Anthropic](https://docs.anthropic.com/en/docs/about-claude/pricing), [OpenAI](https://openai.com/api/pricing/)):

| Model | Input | Output |
|---|---:|---:|
| Claude Haiku 5.5 | $0.10 | $0.50 |
| GPT-5.4 mini | $0.75 | $4.50 |

**Token counts per call** come from provider `usage`, not estimates:
- **Typical call:** the benchmark average. Haiku uses 3,155 input / 380 output tokens; Anthropic adds the output schema to the prompt. GPT-5.4 mini uses 1,157 input / 233 output tokens.
- **Ceiling call:** a 2,000-character listing (4,677 / 2,011 input tokens) with output at the hard `max_tokens` limit of 1,200.
- **No hidden tokens:** thinking is disabled and reasoning effort is `none`.

| Per 30-day month | Haiku 5.5 (deployed) | GPT-5.4 mini |
|---|---:|---:|
| Typical call | $0.00051 | $0.00192 |
| Ceiling call | $0.00107 | $0.00691 |
| **10k/day, expected** (4,900 LLM calls/day) | **$74** | $282 |
| 10k/day, conservative (every request calls the LLM) | $152 | $575 |
| 100k/day, expected | $743 | $2,817 |
| 100k/day, conservative | $1,517 | $5,749 |
| Hard daily ceiling at the demo cap (500 calls/day) | $0.53 | $3.45 |
| Hard daily ceiling at a production cap (12,000 calls/day) | $12.81 | $82.90 |

The daily cap is enforced atomically in Redis before the call, so the ceilings are upper bounds and not just estimates. `/api/analyze` has no LLM cost.

**Infrastructure:**
- **Upstash Redis:** the free tier gives 500K commands/month, then $0.2 per 100K. An uncached parse uses about 6 commands, so 10k requests/day ≈ 1.3M commands/month ≈ $2–3/month. The commands-per-request figure is counted from code, not measured.
- **Vercel:** this deployment is on Hobby, which is non-commercial only. A real product needs a paid plan.

**At 10× (100k/day), in order:**
1. Keep the cheapest model that passes the benchmark; prices differ 3.8× here.
2. Keep the parse cache.
3. Turn on provider prompt caching. About 3,000 of Haiku's input tokens are static (instructions + schema), and cached input costs 10× less. Not implemented.
4. Raise provider rate-limit tiers. 100k/day is about 1.2 requests/s on average, several times that at peak.
5. Consider a deterministic pre-parser only if measurements justify it.

Data volume, not traffic, decides when a database is needed: in memory is fine at 50k deals; at millions, use PostgreSQL with indexes and precomputed aggregates.

## Model choice

The model was chosen by benchmark ([`docs/benchmark.md`](docs/benchmark.md)), not by brand. The benchmark used 15 synthetic Hebrew listings with gold labels: regular, abbreviations, price formats, missing and ambiguous attributes, attributes not in the CSV, a contradiction, and a prompt injection. They were split 10 dev / 5 held-out, and the held-out set was never used for tuning.

| | Haiku 5.5 | GPT-5.4 mini |
|---|---|---|
| Accepted incorrect values (headline metric) | 0 | 0 |
| Validated accuracy, dev / held-out | 99.3% / 100% | 98.6% / 100% |
| Cost per extraction | $0.00051 | $0.00192 |
| Latency p50 | ~2.7 s | ~2.3 s |

**Decision: Claude Haiku 5.5.** The order of criteria was accepted-incorrect → accuracy → cost → latency.
- On the first run both models had the same three problems, which showed that the issue was in our validator, not the models. The fix is described in the AI log.
- 15 listings are a small, AI-authored and author-reviewed set, so they are a weak signal.
- Switching providers is a two-variable config change; both adapters exist.

## Decisions and rejected alternatives

| Considered | Why not | Revisit when |
|---|---|---|
| A second LLM call to write the explanation | Deterministic rules give the same content without cost, latency or a new failure mode | Never for numbers; maybe for free-form Q&A |
| Price regression / hedonic model | ~28 deals per city → overfitting; hard to explain | Full Madlan data |
| Separate backend + database | 530 rows fit in memory; a DB is another moving part | Millions of deals or frequent ingestion |
| Automatic provider failover | Cost and complexity; the manual form is the fallback | A paid SLA requirement |
| Automatic LLM retries | Doubles cost and latency | — |
| Merging property types | A market claim the data doesn't support | Data-backed type similarity |
| An absolute low-price cut-off (100,000 ₪) | Replaced by the internal-consistency rule, which found 26 bad rows | — |
| Recomputing price per m² from price / size | Silently trusts possibly corrupted fields | — |
| Fetching listing URLs | Legal and fragile; could fail during a demo | Listings from Madlan's own DB |
| shadcn/ui | RTL setup risk for little gain; plain Tailwind | A larger UI |
| Accounts, history, i18n, load testing | Out of scope | A real product |

## What was cut and why

| Cut | What exists instead |
|---|---|
| Range bar with the listing marker | Median, range and % as numbers |
| Interactive two-way highlighting of quotes in the text | The quote is shown under each field |
| Debounced automatic re-analysis | A "compare again" button; editing marks the result as stale |
| Automated browser tests (Playwright) in the repo | The 3 scenarios, simulations, mobile view and console were checked in a real browser against a local production build and the deployment |
| GitHub Actions | `npm run verify` locally (typecheck → lint → tests → build) |
| Cards instead of the comparables table on mobile | The table scrolls horizontally inside its card |
| Provider prompt caching | Planned as the first cost step at 10× |

**Known limitations:**
- **English listings:** only the price is accepted, because validation keywords are Hebrew. Non-Hebrew fields stay unknown and are never invented.
- **Shared Redis:** the demo and local runs share one Upstash database (cache, budget, rate limit).
- **No half-open probe in the circuit breaker:** after the 60 s cooldown, several parallel requests may reach the provider.
- **Model output is not fully deterministic:** the same text can yield slightly different fields on a cache miss. Validation and the cache bound the effect.

## If this became a Madlan feature, I'd rebuild first

1. **Full data instead of a 530-deal sample.** Most "no comparison" answers here come from sample size.
2. **Geo-distance comparables** (radius / similar streets) instead of neighborhood-name matching.
3. **An attribute-adjusted price model** (floor, condition, parking…) calibrated on full data. Here those attributes are shown as distributions and explicitly not priced.
4. **Listings from Madlan's DB** instead of pasted text, so extraction is needed only for free-text descriptions.
5. **Extraction-quality monitoring in production:** the share of `unknown` fields, user corrections per field, and a growing labeled set from corrections.

## Missing information: decided vs. asked

| Unclear in the brief | Decision |
|---|---|
| Who the user is and what "useful" means | A buyer checking one listing against actual deals. The brief makes this part of the task, so I decided rather than asked |
| "Market price" | Not claimed: comparison with the historical deals in the provided sample only |
| Deals from different years | Adjusted with the public CBS district index (snapshot committed) |
| Duplicates, contradictory price fields, zero price | Explicit cleaning policy; every excluded id is in the report |
| Date format (`03/04/2024`) | DD/MM, from evidence in the data (see Assumptions) |
| City spellings (תל אביב / ת"א / Tel Aviv) | Explicit alias table; an unknown city fails the build |
| Where listings come from | Pasted text; no scraping |

Questions sent to Madlan: none.

## Acceptance criteria (self-check)

| # | Criterion | Status |
|---|---|---|
| 1 | Public HTTPS URL; public GitHub repo with `asafr@madlan.co.il` invited | URL ✓ · public repo ✓ · collaborator invite ✓ |
| 2 | `lang="he" dir="rtl"`, Hebrew copy, numbers / ₪ / negative % render correctly on desktop and mobile | ✓ bidi isolates + tests; checked at 1280 px and 390 px |
| 3 | Each example gives a form where every extracted field shows a verbatim quote; invalid → unknown; extra attributes as removable quotes | ✓ all 3 through the real model |
| 4 | With the LLM simulated down / slow, the user fills the form manually and gets an analysis; text preserved | ✓ |
| 5 | `/api/analyze` is deterministic and works without Redis and the LLM | ✓ test + live with Redis unreachable |
| 6 | No % comparison with n < 5 or no asking price; n, scope and period next to every % | ✓ invariant tests over all 484 deals |
| 6a | Every result shows the search ladder | ✓ |
| 6b | The rare-type example gives no % and explains why | ✓ |
| 7 | No evaluative words, no green/red value coloring | ✓ test on output text; neutral palette |
| 8 | Golden cleaning numbers; build fails on unknown city / invalid date; shuffled CSV → identical output | ✓ tests |
| 9 | Invariants hold for every usable deal used as a listing | ✓ 484 parameterized tests |
| 10 | Budget cap → `503` without a provider call; Redis failure before the call → `503` without a provider call | ✓ tests + live |
| 11 | Timeout → exactly one provider call, nothing cached, reservation not refunded | ✓ test |
| 12 | Benchmark reports accepted incorrect, hallucinated, false rejections, latency, tokens and cost on the held-out set | ✓ `docs/benchmark.md` |
| 13 | README: cost table with dated sourced prices, assumptions, decisions, cuts, "rebuild first", decided vs. asked, time spent | ✓ this file |
| 14 | AI log with at least one caught bad AI answer | ✓ `docs/AI_LOG.md` |
| 15 | Logs contain no listing text, quotes, raw output or keys | ✓ test + production logs |

## Working with AI

I built this with Claude Code for the design dialogue, data checks and implementation (spec → plan → TDD), and used ChatGPT as a second opinion on parts of the design.

[`docs/AI_LOG.md`](docs/AI_LOG.md) lists the AI answers that were wrong and how each was caught. The headline case: the AI proposed always recomputing price per m² from price / size. I questioned the arbitrary 100,000 ₪ threshold it suggested for one row. Checking that row led to scanning all rows, which found 26 deals whose price fields contradict each other, and the cleaning rule changed.

## Time spent

About 4 hours of work in total. The brief suggested ~5 hours.

## Run locally

Requires Node.js 20.9+.

```bash
npm install
cp .env.example .env.local   # fill in ANTHROPIC_API_KEY and the Upstash URL/token; without Redis, AI parsing stays off (fail-closed)
npm run dev                  # http://localhost:3000 (generated data is committed; the pipeline reruns before build and test)
npm run verify               # typecheck → lint → 574 tests → production build
npm run benchmark            # optional, calls both models (~$0.04); needs both API keys
npm run redis-smoke          # optional, checks the budget Lua script on real Upstash
```

`npm run data` regenerates `data/generated/*` and `docs/cleaning-report.md` from the CSV. `npm run fetch-index` refreshes the CBS snapshot.
