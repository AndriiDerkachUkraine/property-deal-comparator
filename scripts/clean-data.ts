import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { runPipeline, RULES_VERSION } from '@/infrastructure/data/pipeline/clean';
import { renderReport } from '@/infrastructure/data/pipeline/report';
import { datasetVersion } from '@/infrastructure/data/pipeline/version';
import type { IndexSnapshot } from '@/infrastructure/data/pipeline/index-adjustment';

const read = (p: string) => readFileSync(p, 'utf8');
const indexJson = read('data/reference/cbs-dwelling-index-by-district.json');

const { deals, report } = runPipeline(read('data/raw/deals.csv'), {
  cityAliases: JSON.parse(read('data/reference/city-aliases.json')),
  neighborhoodAliases: JSON.parse(read('data/reference/neighborhood-aliases.json')),
  cityDistricts: JSON.parse(read('data/reference/city-districts.json')),
  index: JSON.parse(indexJson) as IndexSnapshot,
});

const dealsJson = JSON.stringify(deals);
const version = datasetVersion(dealsJson, RULES_VERSION, indexJson);
const hoods = new Map<string, Set<string>>();
for (const d of deals) if (d.neighborhood) hoods.set(d.city, (hoods.get(d.city) ?? new Set()).add(d.neighborhood));
const sortedNeighborhoods = Object.fromEntries([...hoods].sort(([a], [b]) => a.localeCompare(b)).map(([city, s]) => [city, [...s].sort()]));

mkdirSync('data/generated', { recursive: true });
writeFileSync('data/generated/deals.json', JSON.stringify({ datasetVersion: version, indexAvailable: report.indexAvailable, indexMonth: report.refMonth, deals }, null, 1) + '\n');
writeFileSync('data/generated/neighborhoods.json', JSON.stringify(sortedNeighborhoods, null, 1) + '\n');
writeFileSync('docs/cleaning-report.md', renderReport(report, version));
console.log(`deals=${deals.length} version=${version} refMonth=${report.refMonth}`);
