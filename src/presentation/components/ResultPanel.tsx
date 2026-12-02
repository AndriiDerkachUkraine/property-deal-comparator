'use client';
import type { AnalyzeResponse } from '@/application/use-cases/analyze-listing';
import type { Deal } from '@/domain/types';
import { describeResult } from '../formatters/fact-text';
import { formatDealDate, formatNis, formatNumber, formatPpsqm } from '../formatters/numbers';

const tri = (v: boolean | null) => (v === true ? 'כן' : v === false ? 'לא' : '—');

function DealsTable({ deals, adjusted }: { deals: Deal[]; adjusted: boolean }) {
  const headers = ['תאריך', 'שכונה', 'חדרים', 'מ"ר', 'קומה', 'מחיר', 'למ"ר', ...(adjusted ? ['למ"ר (מותאם)'] : []), 'מקור', 'ממ"ד'];
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-slate-600">
          <tr>{headers.map((h) => <th key={h} className="p-2 text-start font-medium">{h}</th>)}</tr>
        </thead>
        <tbody>
          {deals.map((d) => (
            <tr key={d.id} className="border-t">
              <td className="p-2">{formatDealDate(d.dealDate, d.datePrecision)}</td>
              <td className="p-2">{d.neighborhood ?? '—'}</td>
              <td className="p-2">{d.rooms === null ? '—' : formatNumber(d.rooms)}</td>
              <td className="p-2">{formatNumber(d.sizeSqm)}</td>
              <td className="p-2">{d.floor === null ? '—' : formatNumber(d.floor)}</td>
              <td className="p-2">{formatNis(d.priceNis)}</td>
              <td className="p-2">{formatPpsqm(d.ppsqm)}</td>
              {adjusted && (
                <td className="p-2">
                  {d.ppsqmAdjusted === null ? '—' : formatPpsqm(d.ppsqmAdjusted)}
                  {d.outlier && <span title="חריג ביחס לחציון העיר — מידע בלבד, לא קביעה שהעסקה שגויה"> ⚠</span>}
                </td>
              )}
              <td className="p-2">{d.source}</td>
              <td className="p-2">{tri(d.hasSafeRoom)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ResultPanel({ result, city, stale }: { result: AnalyzeResponse; city: string; stale: boolean }) {
  const t = describeResult(result, city);
  const adjusted = result.meta.indexMonth !== null;
  return (
    <section className={`space-y-4 ${stale ? 'opacity-50' : ''}`} aria-live="polite">
      {stale && <p className="rounded bg-slate-100 p-2 text-sm">התוצאה אינה מעודכנת — הפרטים שונו. לחצו &quot;השוו מחדש&quot;.</p>}
      <div className="space-y-3 rounded-lg border bg-white p-4">
        <h2 className="text-lg font-semibold">3. השוואה לעסקאות</h2>
        <p className="text-xl font-bold">{t.headline}</p>
        {t.keyFigures.length > 0 && <ul className="grid gap-1 text-base">{t.keyFigures.map((k) => <li key={k}>{k}</li>)}</ul>}
        <ul className="space-y-1 rounded border border-amber-300 bg-amber-50 p-3 text-sm">{t.nearNumber.map((x) => <li key={x}>{x}</li>)}</ul>
      </div>
      <div className="rounded-lg border bg-white p-4">
        <h3 className="mb-2 font-semibold">איך נבחרו העסקאות</h3>
        <ol className="space-y-1 text-sm">{t.ladder.map((l) => <li key={l}>{l}</li>)}</ol>
      </div>
      {t.features.length > 0 && (
        <div className="rounded-lg border bg-white p-4">
          <h3 className="mb-2 font-semibold">מאפיינים: המודעה מול העסקאות</h3>
          <ul className="space-y-1 text-sm">{t.features.map((f) => <li key={f}>{f}</li>)}</ul>
          <p className="mt-2 text-xs text-slate-500">ההשפעה של מאפיינים אלה על המחיר לא חושבה.</p>
        </div>
      )}
      {result.comparables.length > 0 && (
        <div className="rounded-lg border bg-white p-4">
          <h3 className="mb-2 font-semibold">העסקאות שבהשוואה</h3>
          <DealsTable deals={result.comparables} adjusted={adjusted} />
        </div>
      )}
      {result.neighborhoodContext.length > 0 && (
        <div className="rounded-lg border bg-white p-4">
          <h3 className="mb-2 font-semibold">עסקאות בשכונה (הקשר בלבד, לא נכללות בחישוב)</h3>
          <DealsTable deals={result.neighborhoodContext} adjusted={adjusted} />
        </div>
      )}
      <footer className="space-y-1 text-xs text-slate-600">{t.footer.map((f) => <p key={f}>{f}</p>)}</footer>
    </section>
  );
}
