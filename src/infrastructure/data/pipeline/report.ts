import type { CleaningReport } from './clean';

const list = (ids: string[]) => (ids.length ? ids.join(', ') : '—');

export function renderReport(r: CleaningReport, version: string): string {
  const reasons = ['MISSING_SIZE', 'NON_POSITIVE_PRICE', 'INCONSISTENT_PRICE_FIELDS', 'UNRESOLVED_DUPLICATE'] as const;
  const excludedBy = Object.fromEntries(reasons.map((reason) => [reason, r.excluded.filter((e) => e.reason === reason).map((e) => e.id)]));
  const lines = [
    '# Cleaning report', '',
    `Dataset version: \`${version}\` · Index reference month: ${r.refMonth ?? 'none (no-index mode)'}`, '',
    '| Step | Count |', '|---|---:|',
    `| Raw rows | ${r.totalRows} |`,
    `| Exact duplicate rows removed | ${r.exactDuplicateRowsRemoved} |`,
    `| Conflicting duplicates resolved | ${r.conflicts.length} |`,
    `| Conflicting duplicates unresolved (excluded) | ${r.unresolvedConflicts.length} |`,
    `| Unique deals | ${r.uniqueDeals} |`,
    ...reasons.map((reason) => `| Excluded: ${reason} | ${excludedBy[reason].length} |`),
    `| **Usable for price statistics** | **${r.usable}** |`,
    `| Cities after normalization | ${r.cities} |`,
    `| Flagged outliers (informational) | ${r.outliers.length} |`, '',
    '## Conflicting duplicates', '',
    'Rule: keep the row whose price / size matches its own price per m² (within 1 ₪); if that does not decide, prefer the Tax Authority row; otherwise exclude.', '',
    '| Id | Rule | Kept | Dropped |', '|---|---|---|---|',
    ...r.conflicts.map((c) => `| ${c.id} | ${c.rule} | ${c.kept.source} ${c.kept.priceNis} | ${c.dropped.map((d) => `${d.source} ${d.priceNis}`).join('; ')} |`),
    '', '## Excluded deals', '',
    ...reasons.map((reason) => `- **${reason}:** ${list(excludedBy[reason])}`),
    '', 'INCONSISTENT_PRICE_FIELDS: price, size and price per m² contradict each other (tolerance 1 ₪); which field is wrong cannot be determined, so the deal is not used in price statistics.',
    '', '## Flags', '',
    `- Outliers (> 2× or < 0.5× the city median price per m², nominal): ${list(r.outliers)} — informational, not an error claim.`,
    '', '## Known inconsistencies in fields not used for calculations (shown as-is)', '',
    `- Garden apartment on floor ≥ 3: ${list(r.knownInconsistencies.gardenAptHighFloor)}`,
    `- "New from contractor" in a building from ≤ 1980: ${list(r.knownInconsistencies.newFromContractorOldBuilding)}`,
    `- Deal year earlier than year built (possibly an off-plan purchase): ${list(r.knownInconsistencies.dealBeforeYearBuilt)}`,
    '',
  ];
  return lines.join('\n');
}
