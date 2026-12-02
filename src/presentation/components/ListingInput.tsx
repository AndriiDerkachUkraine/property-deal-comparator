'use client';
import { EXAMPLES } from '../examples';
import { MAX_LISTING_CHARS } from '@/domain/listing/normalize-text';

export function ListingInput(p: {
  text: string; onText(t: string): void; onParse(): void; onManual(): void; onCancel(): void;
  loading: boolean; slow: boolean; notice: string | null;
}) {
  return (
    <section className="space-y-3 rounded-lg border bg-white p-4">
      <h2 className="text-lg font-semibold">1. טקסט המודעה</h2>
      <div className="flex flex-wrap gap-2">
        {EXAMPLES.map((e) => (
          <button key={e.id} type="button" onClick={() => p.onText(e.text)} className="rounded-full border px-3 py-1 text-sm hover:bg-slate-100">{e.label}</button>
        ))}
      </div>
      <textarea value={p.text} onChange={(e) => p.onText(e.target.value)} maxLength={MAX_LISTING_CHARS} rows={6}
        className="w-full rounded border p-3" placeholder="הדביקו כאן את טקסט המודעה" aria-label="טקסט המודעה" />
      <p className="text-xs text-slate-500"><bdi>{p.text.length}/{MAX_LISTING_CHARS}</bdi></p>
      {p.notice && <p role="status" className="rounded border border-amber-300 bg-amber-50 p-3 text-sm">{p.notice}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={p.loading || !p.text.trim()} onClick={p.onParse} className="rounded bg-slate-900 px-4 py-2 text-white disabled:opacity-50">
          {p.loading ? 'מנתח…' : 'נתח את המודעה (AI)'}
        </button>
        {p.loading && <button type="button" onClick={p.onCancel} className="rounded border px-4 py-2">ביטול</button>}
        <button type="button" onClick={p.onManual} className="rounded border px-4 py-2">מילוי ידני</button>
      </div>
      {p.loading && p.slow && <p aria-live="polite" className="text-sm text-slate-600">הניתוח לוקח זמן — אפשר למלא את הטופס ידנית בינתיים.</p>}
    </section>
  );
}
