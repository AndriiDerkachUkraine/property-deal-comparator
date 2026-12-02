# Cleaning report

Dataset version: `85e22bd0f8bb` · Index reference month: 2026-08

| Step | Count |
|---|---:|
| Raw rows | 530 |
| Exact duplicate rows removed | 6 |
| Conflicting duplicates resolved | 4 |
| Conflicting duplicates unresolved (excluded) | 0 |
| Unique deals | 520 |
| Excluded: MISSING_SIZE | 9 |
| Excluded: NON_POSITIVE_PRICE | 1 |
| Excluded: INCONSISTENT_PRICE_FIELDS | 26 |
| Excluded: UNRESOLVED_DUPLICATE | 0 |
| **Usable for price statistics** | **484** |
| Cities after normalization | 18 |
| Flagged outliers (informational) | 4 |

## Conflicting duplicates

Rule: keep the row whose price / size matches its own price per m² (within 1 ₪); if that does not decide, prefer the Tax Authority row; otherwise exclude.

| Id | Rule | Kept | Dropped |
|---|---|---|---|
| D100017 | CONSISTENCY | רשות המסים 1919000 | מתווך 1851548 |
| D100032 | CONSISTENCY | בעל נכס 5141000 | מתווך 5343137 |
| D100124 | CONSISTENCY | רשות המסים 5727000 | מתווך 5429440 |
| D100303 | CONSISTENCY | בעל נכס 6064000 | מתווך 6195332 |

## Excluded deals

- **MISSING_SIZE:** D100013, D100025, D100056, D100223, D100236, D100259, D100318, D100370, D100475
- **NON_POSITIVE_PRICE:** D100251
- **INCONSISTENT_PRICE_FIELDS:** D100044, D100075, D100078, D100085, D100109, D100178, D100206, D100283, D100300, D100313, D100317, D100328, D100331, D100362, D100390, D100414, D100417, D100426, D100430, D100431, D100434, D100444, D100449, D100480, D100510, D100513
- **UNRESOLVED_DUPLICATE:** —

INCONSISTENT_PRICE_FIELDS: price, size and price per m² contradict each other (tolerance 1 ₪); which field is wrong cannot be determined, so the deal is not used in price statistics.

## Flags

- Outliers (> 2× or < 0.5× the city median price per m², nominal): D100001, D100137, D100160, D100193 — informational, not an error claim.

## Known inconsistencies in fields not used for calculations (shown as-is)

- Garden apartment on floor ≥ 3: D100019, D100044, D100051, D100063, D100065, D100072, D100076, D100089, D100091, D100092, D100099, D100101, D100130, D100147, D100153, D100176, D100215, D100216, D100217, D100221, D100261, D100265, D100291, D100308, D100328, D100348, D100353, D100354, D100381, D100415, D100435, D100436, D100444, D100446, D100450, D100456, D100465, D100480, D100486, D100496, D100499, D100505, D100512, D100517
- "New from contractor" in a building from ≤ 1980: D100013, D100027, D100049, D100079, D100080, D100087, D100108, D100116, D100145, D100161, D100172, D100192, D100229, D100231, D100243, D100257, D100330, D100340, D100351, D100372, D100396, D100413, D100416, D100421, D100422, D100432, D100448, D100490, D100511
- Deal year earlier than year built (possibly an off-plan purchase): D100045, D100056, D100212, D100244, D100378, D100415
