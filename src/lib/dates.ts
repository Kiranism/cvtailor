/**
 * Resume dates are partial: most resumes say "Jan 2020" or just "2020", never a
 * day. Stored values are therefore one of:
 *   'YYYY-MM'     (what the app writes now)
 *   'YYYY-MM-DD'  (legacy rows; still accepted and rendered)
 *   'YYYY'        (year-only resumes)
 *   ''            (unknown, or — as an end date — "Present")
 *
 * Pure module: used by the client form, the server parser and the PDF
 * templates.
 */

export const PARTIAL_DATE_RE = /^\d{4}(-(0[1-9]|1[0-2])(-\d{2})?)?$/;

export const isPartialDate = (v: string): boolean =>
  v === '' || PARTIAL_DATE_RE.test(v);

const MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  sept: 9,
  oct: 10,
  nov: 11,
  dec: 12
};

const pad = (n: number) => String(n).padStart(2, '0');

const PRESENT_RE =
  /^(present|current|currently|now|today|ongoing|to date|till date|actuel|heute)$/i;

export const isPresentWord = (v: string): boolean => PRESENT_RE.test(v.trim());

/**
 * Best-effort normalization of a free-form resume date to the stored format.
 * Never invents precision: "2020" stays "2020" (no month is made up).
 * Returns '' for "Present"-style words and for anything unparseable.
 */
export function normalizePartialDate(input: unknown): string {
  if (typeof input !== 'string') return '';
  const raw = input.trim().replace(/\s+/g, ' ');
  if (!raw || isPresentWord(raw)) return '';

  // Already stored format (incl. legacy full ISO dates) → keep month precision.
  let m = /^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/.exec(raw);
  if (m) {
    const month = Number(m[2]);
    return month >= 1 && month <= 12 ? `${m[1]}-${pad(month)}` : m[1];
  }

  // "2020"
  m = /^(\d{4})$/.exec(raw);
  if (m) return m[1];

  // "01/2020", "1.2020", "01-2020"
  m = /^(\d{1,2})[/.\-](\d{4})$/.exec(raw);
  if (m) {
    const month = Number(m[1]);
    return month >= 1 && month <= 12 ? `${m[2]}-${pad(month)}` : m[2];
  }

  // "2020/01"
  m = /^(\d{4})[/.](\d{1,2})$/.exec(raw);
  if (m) {
    const month = Number(m[2]);
    return month >= 1 && month <= 12 ? `${m[1]}-${pad(month)}` : m[1];
  }

  // "Jan 2020", "January, 2020", "Jan '20"
  m = /^([a-z]{3,9})\.?,?\s+'?(\d{2}|\d{4})$/i.exec(raw);
  if (m) {
    const month = MONTHS[m[1].slice(0, 3).toLowerCase()];
    let year = m[2];
    if (year.length === 2) year = (Number(year) > 50 ? '19' : '20') + year;
    if (month) return `${year}-${pad(month)}`;
  }

  // Last resort: a 4-digit year anywhere ("Summer 2019").
  m = /\b(19\d{2}|20\d{2})\b/.exec(raw);
  return m ? m[1] : '';
}

/** 'YYYY-MM-DD' | 'YYYY-MM' | 'YYYY' → { year, month } ('' when absent). */
export function splitPartialDate(v: string | null | undefined): {
  year: string;
  month: string;
} {
  const m = /^(\d{4})(?:-(\d{2}))?/.exec(v ?? '');
  return { year: m?.[1] ?? '', month: m?.[2] ?? '' };
}
