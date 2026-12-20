/** Shared import-eval plumbing: PDF text extraction (same layout code as the
 * browser), scoring against a fixture, a small concurrency pool, reporting. */
import path from 'node:path';
import { createRequire } from 'node:module';
import { layoutPage, type TextRun } from '@/features/profile/utils/pdf-layout';
import type { parseResumeToProfile } from '@/server/services/parse-profile';
import { normalizePartialDate } from '@/lib/dates';
import type { Fixture } from './fixtures';

export const OUT = path.resolve('evals/.out');
const require = createRequire(import.meta.url);

// pdfjs-dist is only reachable through react-pdf under pnpm's strict layout.
async function loadPdfjs() {
  const p = require.resolve('pdfjs-dist/legacy/build/pdf.mjs', {
    paths: [path.dirname(require.resolve('react-pdf'))]
  });
  return (await import(p)) as typeof import('react-pdf').pdfjs;
}

export async function extract(pdf: Uint8Array): Promise<string> {
  const pdfjs = await loadPdfjs();
  const doc = await pdfjs.getDocument({ data: pdf, useSystemFonts: true })
    .promise;
  const pages: string[] = [];
  const links = new Set<string>();
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    const runs: TextRun[] = [];
    for (const item of content.items) {
      if (!('str' in item) || !item.str.trim()) continue;
      runs.push({
        str: item.str,
        x: item.transform[4],
        y: item.transform[5],
        w: item.width,
        h: Math.abs(item.height) || Math.abs(item.transform[3]) || 10
      });
    }
    pages.push(layoutPage(runs, page.getViewport({ scale: 1 }).width));
    for (const a of await page.getAnnotations()) {
      const url = (a as { url?: string }).url;
      if (url && /^(https?:|mailto:)/i.test(url))
        links.add(url.replace(/^mailto:/i, ''));
    }
  }
  await doc.destroy();
  let text = pages.join('\n\n');
  if (links.size)
    text += `\n\n<links>\n${[...links].map((l) => `- ${l}`).join('\n')}\n</links>`;
  return text;
}

// ---------------------------------------------------------------------------
// Scoring
// ---------------------------------------------------------------------------

const squash = (v = '') => v.toLowerCase().replace(/[^a-z0-9]/g, '');
const norm = (v = '') =>
  v
    .replace(/\*\*/g, '')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
const bulletsOf = (desc = '') =>
  desc
    .split('\n')
    .map((l) => norm(l.replace(/^\s*[-*•]\s+/, '')))
    .filter(Boolean);

export type Ratio = [number, number]; // [hit, total]
export const pct = ([h, t]: Ratio) =>
  t === 0 ? '—' : `${Math.round((h / t) * 100)}%`;
export const add = (a: Ratio, b: Ratio): Ratio => [a[0] + b[0], a[1] + b[1]];

export type Score = Record<
  | 'contact'
  | 'roles'
  | 'bulletsR'
  | 'bulletsP'
  | 'skillsR'
  | 'skillsP'
  | 'projects'
  | 'langs'
  | 'edu',
  Ratio
> & { flags: number; summary: boolean | null };

export function score(
  fx: Fixture,
  out: Pick<
    Awaited<ReturnType<typeof parseResumeToProfile>>,
    'profile' | 'warnings'
  >
): Score {
  const t = fx.resume;
  const pd = t.personal_details!;
  const p = out.profile;

  const contactChecks: boolean[] = [
    squash(p.firstname) === squash(pd.fname),
    squash(p.lastname) === squash(pd.lname),
    p.email.toLowerCase() === (pd.email ?? '').toLowerCase(),
    p.contactno.replace(/\D/g, '') === (pd.phone ?? '').replace(/\D/g, ''),
    ...(['linkedin', 'github', 'website'] as const)
      .filter((k) => pd[k])
      .map((k) => squash(p[k]).includes(squash(pd[k] ?? '')))
  ];

  let roles: Ratio = [0, 0];
  let bulletsR: Ratio = [0, 0];
  for (const tj of t.jobs ?? []) {
    roles = add(roles, [0, 1]);
    const oj = p.jobs.find(
      (j) =>
        squash(j.employer) === squash(tj.employer) &&
        squash(j.jobTitle) === squash(tj.jobTitle)
    );
    const truthBullets = bulletsOf(tj.description);
    bulletsR = add(bulletsR, [0, truthBullets.length]);
    if (!oj) continue;
    const datesOk =
      oj.startDate === normalizePartialDate(tj.startDate) &&
      oj.endDate === normalizePartialDate(tj.endDate);
    if (datesOk) roles = add(roles, [1, 0]);
    const ob = new Set(bulletsOf(oj.description));
    bulletsR = add(bulletsR, [truthBullets.filter((b) => ob.has(b)).length, 0]);
  }

  const allTruthBullets = new Set([
    ...(t.jobs ?? []).flatMap((j) => bulletsOf(j.description)),
    ...(t.educations ?? []).flatMap((e) => bulletsOf(e.description)),
    ...(t.projects ?? []).flatMap((pr) => bulletsOf(pr.description))
  ]);
  const outBullets = [
    ...p.jobs.flatMap((j) => bulletsOf(j.description)),
    ...p.educations.flatMap((e) => bulletsOf(e.description)),
    ...p.projects.flatMap((pr) => bulletsOf(pr.description))
  ];
  const bulletsP: Ratio = [
    outBullets.filter((b) => allTruthBullets.has(b)).length,
    outBullets.length
  ];

  const truthSkills = [
    ...(t.skills ?? []).map((s) => s.skill_name),
    ...(t.tools ?? []).map((s) => s.tool_name)
  ].map(squash);
  const outSkills = p.skills.map(squash);
  const skillsR: Ratio = [
    truthSkills.filter((s) => outSkills.includes(s)).length,
    truthSkills.length
  ];
  const skillsP: Ratio = [
    outSkills.filter((s) => truthSkills.includes(s)).length,
    outSkills.length
  ];

  const recall = (truth: string[], got: string[]): Ratio => [
    truth.filter((x) => got.map(squash).includes(squash(x))).length,
    truth.length
  ];

  return {
    contact: [contactChecks.filter(Boolean).length, contactChecks.length],
    roles,
    bulletsR,
    bulletsP,
    skillsR,
    skillsP,
    projects: recall(
      (t.projects ?? []).map((x) => x.name),
      p.projects.map((x) => x.name)
    ),
    langs: recall(
      (t.languages ?? []).map((x) => x.lang_name),
      p.languages.map((x) => x.name)
    ),
    edu: recall(
      (t.educations ?? []).map((x) => x.school),
      p.educations.map((x) => x.school)
    ),
    flags: out.warnings.filter((w) => /^(jobs|educations)\./.test(w.path))
      .length,
    summary: pd.summary ? norm(p.summary) === norm(pd.summary) : null
  };
}

// ---------------------------------------------------------------------------

export async function pool<T, R>(
  items: T[],
  n: number,
  fn: (t: T) => Promise<R>
) {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (i < items.length) {
        const k = i++;
        out[k] = await fn(items[k]);
      }
    })
  );
  return out;
}
