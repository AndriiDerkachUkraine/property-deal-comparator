'use client';
import { CONDITIONS, PROPERTY_TYPES } from '@/domain/types';
import type { ListingField } from '@/domain/listing/fields';
import type { FieldStatusUI, FormValues } from '../form-model';

type Kind = 'city' | 'neighborhood' | 'type' | 'condition' | 'number' | 'bool';
const COMPARED: [ListingField, string, Kind][] = [
  ['city', 'עיר', 'city'], ['neighborhood', 'שכונה', 'neighborhood'], ['propertyType', 'סוג נכס', 'type'],
  ['rooms', 'חדרים', 'number'], ['sizeSqm', 'שטח (מ"ר)', 'number'], ['askingPrice', 'מחיר מבוקש (₪)', 'number'],
];
const NOT_COMPARED: [ListingField, string, Kind][] = [
  ['floor', 'קומה', 'number'], ['totalFloors', 'קומות בבניין', 'number'], ['yearBuilt', 'שנת בנייה', 'number'], ['condition', 'מצב', 'condition'],
  ['hasElevator', 'מעלית', 'bool'], ['hasParking', 'חניה', 'bool'], ['hasBalcony', 'מרפסת', 'bool'], ['hasSafeRoom', 'ממ"ד', 'bool'],
];
const BADGE: Record<FieldStatusUI, [string, string]> = {
  extracted: ['זוהה מהטקסט', 'bg-sky-100 text-sky-900'], manual: ['הוזן ידנית', 'bg-slate-200 text-slate-800'], unknown: ['לא ידוע', 'bg-slate-100 text-slate-500'],
};

export function ConfirmForm(p: {
  values: FormValues; statuses: Record<ListingField, FieldStatusUI>; quotes: Partial<Record<ListingField, string>>;
  errors: Partial<Record<ListingField, string>>; cities: readonly string[]; neighborhoods: readonly string[];
  extraQuotes: string[]; onRemoveExtra(i: number): void; onChange(f: ListingField, v: string): void; onSubmit(): void; stale: boolean;
}) {
  const input = (f: ListingField, label: string, kind: Kind) => {
    const common = { id: f, value: p.values[f], onChange: (e: { target: { value: string } }) => p.onChange(f, e.target.value), className: 'w-full rounded border p-2', 'aria-invalid': !!p.errors[f] };
    const control =
      kind === 'city' ? <select {...common}><option value="">בחרו עיר</option>{p.cities.map((c) => <option key={c}>{c}</option>)}</select>
      : kind === 'type' ? <select {...common}><option value="">בחרו סוג</option>{PROPERTY_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
      : kind === 'condition' ? <select {...common}><option value="">לא ידוע</option>{CONDITIONS.map((t) => <option key={t}>{t}</option>)}</select>
      : kind === 'bool' ? <select {...common}><option value="">לא ידוע</option><option value="yes">כן</option><option value="no">לא</option></select>
      : kind === 'neighborhood' ? <><input {...common} list="hoods" /><datalist id="hoods">{p.neighborhoods.map((n) => <option key={n} value={n} />)}</datalist></>
      : <input {...common} inputMode="decimal" dir="ltr" className="w-full rounded border p-2 text-end" />;
    const [badge, cls] = BADGE[p.statuses[f]];
    return (
      <div key={f} className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={f} className="text-sm font-medium">{label}</label>
          <span className={`rounded px-2 py-0.5 text-xs ${cls}`}>{badge}</span>
        </div>
        {control}
        {p.quotes[f] && p.statuses[f] === 'extracted' && <p className="text-xs text-slate-500">מתוך המודעה: «{p.quotes[f]}»</p>}
        {p.errors[f] && <p className="text-xs text-red-700">{p.errors[f]}</p>}
      </div>
    );
  };
  return (
    <section className="space-y-4 rounded-lg border bg-white p-4">
      <h2 className="text-lg font-semibold">2. אישור הפרטים</h2>
      <fieldset className="grid grid-cols-1 gap-3 sm:grid-cols-2"><legend className="mb-2 text-sm font-semibold">משמש להשוואה</legend>{COMPARED.map(([f, l, k]) => input(f, l, k))}</fieldset>
      <fieldset className="grid grid-cols-1 gap-3 sm:grid-cols-2"><legend className="mb-2 text-sm font-semibold">לא נכלל בחישוב</legend>{NOT_COMPARED.map(([f, l, k]) => input(f, l, k))}</fieldset>
      {p.extraQuotes.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-semibold">מוזכר במודעה ואינו קיים בנתוני העסקאות — לא נכלל בהשוואה</p>
          <ul className="flex flex-wrap gap-2">
            {p.extraQuotes.map((q, i) => (
              <li key={`${q}-${i}`} className="flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-sm">
                «{q}» <button type="button" aria-label={`הסרת ${q}`} onClick={() => p.onRemoveExtra(i)} className="text-slate-500">×</button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <button type="button" onClick={p.onSubmit} className="rounded bg-slate-900 px-4 py-2 text-white">{p.stale ? 'השוו מחדש' : 'השוו לעסקאות'}</button>
    </section>
  );
}
