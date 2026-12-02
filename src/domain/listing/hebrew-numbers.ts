const NUMBER = /(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(מיליון|מליון|אלף|מ'(?=\s*(?:₪|ש"ח|שקל)))?/g;

export function numbersIn(text: string): number[] {
  const out: number[] = [];
  for (const m of text.matchAll(NUMBER)) {
    const n = Number(m[1].replace(/,/g, ''));
    if (!Number.isFinite(n)) continue;
    out.push(m[2] === 'אלף' ? Math.round(n * 1_000) : m[2] ? Math.round(n * 1_000_000) : n);
  }
  return out;
}
