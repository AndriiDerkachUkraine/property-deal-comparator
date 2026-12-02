'use client';
import { useEffect, useRef, useState } from 'react';
import type { ListingField } from '@/domain/listing/fields';
import type { ParseResponse } from '@/application/use-cases/parse-listing';
import type { AnalyzeResponse } from '@/application/use-cases/analyze-listing';
import { EMPTY_FORM, UNKNOWN_STATUSES, formFromParse, toAnalyzeRequest, type FieldStatusUI, type FormValues } from '@/presentation/form-model';
import { ListingInput } from '@/presentation/components/ListingInput';
import { ConfirmForm } from '@/presentation/components/ConfirmForm';
import { ResultPanel } from '@/presentation/components/ResultPanel';
import cityAliases from '../../data/reference/city-aliases.json';
import neighborhoods from '../../data/generated/neighborhoods.json';

const CITIES = [...new Set(Object.values(cityAliases))].sort();
const PARSE_NOTICE: Record<string, string> = {
  rate_limited: 'נשלחו יותר מדי בקשות לניתוח. אפשר למלא את הטופס ידנית.',
  budget_exhausted: 'ניתוח AI אינו זמין כרגע (מכסה יומית). אפשר למלא את הטופס ידנית.',
  ai_unavailable: 'ניתוח AI אינו זמין כרגע. אפשר למלא את הטופס ידנית — הטקסט נשמר.',
  timeout: 'הניתוח לקח יותר מדי זמן. אפשר למלא את הטופס ידנית — הטקסט נשמר.',
  invalid_output: 'התשובה מהמודל לא הייתה תקינה. אפשר למלא את הטופס ידנית.',
  too_long: 'הטקסט ארוך מדי.',
  empty_text: 'יש להדביק טקסט.',
};

interface FormState {
  open: boolean; values: FormValues; statuses: Record<ListingField, FieldStatusUI>;
  quotes: Partial<Record<ListingField, string>>; extraQuotes: string[]; errors: Partial<Record<ListingField, string>>;
}
const INITIAL_FORM: FormState = { open: false, values: EMPTY_FORM, statuses: UNKNOWN_STATUSES, quotes: {}, extraQuotes: [], errors: {} };

export default function Page() {
  const [text, setText] = useState('');
  const [parse, setParse] = useState<{ loading: boolean; slow: boolean; notice: string | null }>({ loading: false, slow: false, notice: null });
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [analysis, setAnalysis] = useState<{ result: AnalyzeResponse | null; stale: boolean; error: string | null }>({ result: null, stale: false, error: null });
  const parseRun = useRef<{ id: number; abort: AbortController | null }>({ id: 0, abort: null });
  const manualStarted = useRef(false);

  useEffect(() => {
    if (!parse.loading) return;
    const t = setTimeout(() => setParse((p) => ({ ...p, slow: true })), 3000);
    return () => clearTimeout(t);
  }, [parse.loading]);

  function openManual(notice: string | null = null) {
    parseRun.current.abort?.abort();
    parseRun.current.id++;
    setParse({ loading: false, slow: false, notice });
    setForm((f) => (f.open ? f : { ...f, open: true }));
  }

  async function runParse() {
    const id = ++parseRun.current.id;
    const abort = new AbortController();
    parseRun.current.abort = abort;
    manualStarted.current = false;
    const simulate = new URLSearchParams(window.location.search).get('simulate');
    const label = (notice: string) => (simulate ? `מצב סימולציה (${simulate}): ${notice}` : notice);
    setParse({ loading: true, slow: false, notice: simulate ? `מצב סימולציה: ${simulate}` : null });
    try {
      const res = await fetch('/api/parse', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, simulate }), signal: abort.signal });
      const body = await res.json();
      if (id !== parseRun.current.id || manualStarted.current) return;
      if (!res.ok) { openManual(label(PARSE_NOTICE[body.error] ?? PARSE_NOTICE.ai_unavailable)); return; }
      setForm({ open: true, ...formFromParse(body as ParseResponse), errors: {} });
      setAnalysis((a) => (a.result ? { ...a, stale: true } : a));
      setParse({ loading: false, slow: false, notice: null });
    } catch {
      if (id === parseRun.current.id && !abort.signal.aborted) openManual(label(PARSE_NOTICE.ai_unavailable));
    }
  }

  function change(field: ListingField, value: string) {
    manualStarted.current = true;
    setForm((f) => ({ ...f, values: { ...f.values, [field]: value }, statuses: { ...f.statuses, [field]: 'manual' }, errors: { ...f.errors, [field]: undefined } }));
    setAnalysis((a) => (a.result ? { ...a, stale: true } : a));
  }

  async function submit() {
    const r = toAnalyzeRequest(form.values);
    if (!r.ok) {
      setForm((f) => ({ ...f, errors: r.errors }));
      const first = document.querySelector<HTMLElement>(Object.keys(r.errors).map((f) => `#${f}`).join(','));
      first?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      first?.focus({ preventScroll: true });
      return;
    }
    const res = await fetch('/api/analyze', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(r.request) });
    if (!res.ok) { setAnalysis({ result: null, stale: false, error: 'לא ניתן לנתח את הפרטים. בדקו את הערכים בטופס.' }); return; }
    setAnalysis({ result: (await res.json()) as AnalyzeResponse, stale: false, error: null });
  }

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
      <div className="space-y-6">
        <ListingInput text={text} onText={setText} onParse={runParse} onManual={() => openManual()} onCancel={() => openManual(null)}
          loading={parse.loading} slow={parse.slow} notice={parse.notice} />
        {form.open && (
          <ConfirmForm values={form.values} statuses={form.statuses} quotes={form.quotes} errors={form.errors} cities={CITIES}
            neighborhoods={(neighborhoods as Record<string, string[]>)[form.values.city] ?? []} extraQuotes={form.extraQuotes}
            onRemoveExtra={(i) => setForm((f) => ({ ...f, extraQuotes: f.extraQuotes.filter((_, j) => j !== i) }))}
            onChange={change} onSubmit={submit} stale={analysis.stale} />
        )}
      </div>
      <div>
        {analysis.error && <p className="rounded border border-red-300 bg-red-50 p-3 text-sm">{analysis.error}</p>}
        {analysis.result && <ResultPanel result={analysis.result} city={form.values.city} stale={analysis.stale} />}
      </div>
    </div>
  );
}
