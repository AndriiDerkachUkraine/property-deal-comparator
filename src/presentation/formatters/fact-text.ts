import type { AnalyzeResponse } from '@/application/use-cases/analyze-listing';
import type { Fact, Feature } from '@/domain/analysis/analysis-facts';
import type { SearchAttempt, SkipReason } from '@/domain/analysis/comparable-selection';
import { formatMonth, formatNumber, formatPercentSigned, formatPpsqm, formatTolerance } from './numbers';

export const FEATURE_LABELS: Record<Feature, string> = { hasElevator: 'מעלית', hasParking: 'חניה', hasBalcony: 'מרפסת', hasSafeRoom: 'ממ"ד' };
const SKIP_TEXT: Record<SkipReason, string> = { NO_NEIGHBORHOOD: 'לא צוינה שכונה', NEIGHBORHOOD_NOT_IN_DATA: 'השכונה אינה מופיעה בנתונים', NO_INDEX: 'אין מדד להתאמת מחירים' };
const tri = (v: boolean | null) => (v === true ? 'כן' : v === false ? 'לא' : 'לא ידוע');

type Find = <C extends Fact['code']>(code: C) => Extract<Fact, { code: C }> | undefined;

export interface ResultText { headline: string; keyFigures: string[]; nearNumber: string[]; ladder: string[]; features: string[]; footer: string[] }

const dealCount = (n: number, similar: boolean) =>
  n === 1 ? (similar ? 'עסקה אחת דומה' : 'עסקה אחת') : `${formatNumber(n)} עסקאות${similar ? ' דומות' : ''}`;

export function describeResult(r: AnalyzeResponse, city: string): ResultText {
  const find: Find = (code) => r.facts.find((f) => f.code === code) as never;
  const n = find('SAMPLE')!.n;
  const search = find('SEARCH_LEVEL')!;
  const median = find('MEDIAN_PPSQM');
  const range = find('RANGE_PPSQM');
  const listing = find('LISTING_PPSQM');
  const vs = find('LISTING_VS_MEDIAN');
  const deals = dealCount(n, true);

  let headline: string;
  if (r.state === 'NO_COMPARABLES') headline = 'לא נמצאו עסקאות דומות בנתונים';
  else if (r.state === 'DEALS_ONLY') headline = `${n === 1 ? 'נמצאה' : 'נמצאו'} רק ${deals} — מעט מדי לחישוב חציון`;
  else if (r.state === 'MEDIAN_ONLY') headline = `נמצאו ${deals} — מעט מדי להשוואה באחוזים`;
  else if (vs) {
    const where = vs.rangePosition === 'within' ? 'בתוך טווח העסקאות' : vs.rangePosition === 'above' ? 'מעל המחיר הגבוה ביותר בעסקאות' : 'מתחת למחיר הנמוך ביותר בעסקאות';
    headline = vs.diffPct === 0
      ? `המחיר המבוקש למ"ר שווה לחציון של ${deals}; ${where}`
      : `המחיר המבוקש למ"ר ${formatPercentSigned(vs.diffPct)} ביחס לחציון של ${deals}; ${where}`;
  } else headline = `חציון המחיר למ"ר ב-${deals}`;

  const keyFigures: string[] = [];
  if (listing) keyFigures.push(`מחיר מבוקש: ${formatPpsqm(listing.value)}`);
  if (median) keyFigures.push(`חציון העסקאות: ${formatPpsqm(median.value)}`);
  if (range) keyFigures.push(`טווח: ${formatPpsqm(range.min)} – ${formatPpsqm(range.max)}`);

  const scope = search.scope === 'neighborhood' ? 'בשכונה' : `בכל ${city}`;
  const window = search.window === '24m' ? 'ב-24 החודשים האחרונים' : 'מכל תקופת הנתונים';
  const criteria = `${scope}, ${window}, ${formatTolerance(search.roomsTol)} חדרים, ${formatTolerance(search.sizeTol * 100, '%')} שטח`;
  const nearNumber = [`על בסיס ${deals}: ${criteria}`];
  if (r.state === 'COMPARISON_LOW_SAMPLE') nearNumber.push('מדגם קטן (פחות מ-10 עסקאות) — יש להתייחס בזהירות');
  if (search.level > 1) nearNumber.push('החיפוש הורחב כי ברמות המצומצמות יותר לא נמצאו מספיק עסקאות');
  if (median?.adjusted && median.indexMonth) nearNumber.push(`המחירים מותאמים למדד מחירי הדירות של הלמ"ס לפי מחוז, נכון ל-${formatMonth(median.indexMonth)}`);
  if (find('NO_INDEX_ADJUSTMENT')) nearNumber.push('המחירים אינם מותאמים למדד — עסקאות ותיקות עלולות להטות');
  if (find('ROOMS_FILTER_SKIPPED')) nearNumber.push('לא צוין מספר חדרים — לא סוננו לפי חדרים');
  if (find('NEIGHBORHOOD_NOT_IN_DATA')) nearNumber.push('השכונה שצוינה אינה מופיעה בנתונים — ההשוואה ברמת העיר');
  const outliers = find('OUTLIERS_PRESENT');
  if (outliers) nearNumber.push(outliers.dealIds.length === 1
    ? 'אחת מהעסקאות חריגה במחיר למ"ר ביחס לחציון העיר (מסומנת ⚠)'
    : `${formatNumber(outliers.dealIds.length)} מהעסקאות חריגות במחיר למ"ר ביחס לחציון העיר (מסומנות ⚠)`);

  const ladder = search.attempts.map((a: SearchAttempt) =>
    a.status === 'skipped' ? `רמה ${a.level}: דולגה — ${SKIP_TEXT[a.reason]}` : `רמה ${a.level}: ${dealCount(a.n, false)} ${a.n >= 5 ? '✓' : '✗'}`);

  const features = r.facts.flatMap((f) => (f.code === 'FEATURE_DISTRIBUTION'
    ? [`${FEATURE_LABELS[f.feature]}: במודעה ${tri(f.listingValue)} · בעסקאות ${formatNumber(f.yes)} כן / ${formatNumber(f.no)} לא / ${formatNumber(f.unknown)} לא ידוע`]
    : []));

  const footer = [
    'מחיר מבוקש ומחיר עסקה בפועל עשויים להיות שונים; הנתונים הקיימים אינם מאפשרים לקבוע את גודל הפער.',
    'מאפיינים כמו מעלית, חניה, מרפסת וממ"ד מוצגים להשוואה בלבד; השפעתם על המחיר לא חושבה.',
    'הנתונים הם מדגם של עסקאות ואינם מייצגים את כלל השוק. גם 10 עסקאות ומעלה אינן מבטיחות מדגם מייצג.',
  ];
  return { headline, keyFigures, nearNumber, ladder, features, footer };
}
