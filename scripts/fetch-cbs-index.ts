import { writeFileSync } from 'node:fs';

const DISTRICTS: Record<string, string> = {
  '60000': 'Jerusalem', '60100': 'North', '60200': 'Haifa', '60300': 'Center', '60400': 'Tel Aviv', '60500': 'South',
};
const URL_TEMPLATE = 'https://api.cbs.gov.il/index/data/price?id={code}&format=json&download=false&lang=en&startPeriod=01-2020&endPeriod=12-2026';

type CbsPoint = { year: number; month: number; currBase: { value: number } };

async function main() {
  const districts: Record<string, { name: string; series: Record<string, number> }> = {};
  for (const [code, name] of Object.entries(DISTRICTS)) {
    const res = await fetch(URL_TEMPLATE.replace('{code}', code));
    if (!res.ok) throw new Error(`CBS ${code}: HTTP ${res.status}`);
    const json = (await res.json()) as { month: { date: CbsPoint[] }[] };
    const series: Record<string, number> = {};
    for (const p of json.month[0].date) series[`${p.year}-${String(p.month).padStart(2, '0')}`] = p.currBase.value;
    districts[code] = { name, series: Object.fromEntries(Object.entries(series).sort(([a], [b]) => a.localeCompare(b))) };
  }
  const snapshot = {
    source: URL_TEMPLATE,
    retrievedAt: new Date().toISOString().slice(0, 10),
    note: 'CBS Index of Prices of Dwellings by District (subject 166). API labels values "base October 2017" but levels are on an older chained base; only ratios are used. Latest values are provisional.',
    districts,
  };
  writeFileSync('data/reference/cbs-dwelling-index-by-district.json', JSON.stringify(snapshot, null, 2) + '\n');
  console.log('saved', Object.keys(districts).length, 'districts');
}

main().catch((e) => { console.error(e); process.exit(1); });
