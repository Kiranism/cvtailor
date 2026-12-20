/**
 * Import eval: fixture → real PDF (every app template) → text extraction (same
 * layout code as the browser) → parseResumeToProfile (live model) → scored
 * against the fixture. Run:  pnpm eval:import [fixtureId|templateId ...]
 *
 * Scores per run:
 *   contact    name/email/phone/links recovered
 *   roles      truth roles found (title+employer) with correct dates
 *   bulletsR   truth bullets recovered VERBATIM (recall)
 *   bulletsP   output bullets that are verbatim truth (precision; < 100% =
 *              rewritten or invented text — the hallucination signal)
 *   skillsR/P  skills+tools recall / precision
 *   projects, langs, edu   recall
 *   flags      grounding warnings raised by the parser (false alarms on a
 *              clean resume)
 */
import fs from 'node:fs';
import path from 'node:path';
import { renderToBuffer, Font } from '@react-pdf/renderer';
import TemplateFive from '@/features/resume/templates/templateFive';
import TemplateFour from '@/features/resume/templates/templateFour';
import TemplateSix from '@/features/resume/templates/templateSix';
import TemplateEight from '@/features/resume/templates/templateEight';
import TemplateNine from '@/features/resume/templates/templateNine';
import { parseResumeToProfile } from '@/server/services/parse-profile';
import { FIXTURES } from './fixtures';
import { OUT, add, extract, pct, pool, score, type Ratio } from './lib';
import { DenseLayout, SidebarLayout } from './layouts';

Font.registerHyphenationCallback((w) => [w]);

const TEMPLATES = {
  'template-five': TemplateFive,
  'template-four': TemplateFour,
  'template-six': TemplateSix,
  'template-eight': TemplateEight,
  'template-nine': TemplateNine,
  // Harder, non-app layouts (two-column sidebar; dense with label-only links).
  'wild-sidebar': SidebarLayout,
  'wild-dense': DenseLayout
} as const;

async function main() {
  const filters = process.argv.slice(2);
  const runs = FIXTURES.flatMap((fx) =>
    Object.entries(TEMPLATES).map(([tid, T]) => ({ fx, tid, T }))
  ).filter(
    (r) =>
      filters.length === 0 ||
      filters.includes(r.fx.id) ||
      filters.includes(r.tid)
  );
  fs.mkdirSync(OUT, { recursive: true });
  console.log(`Running ${runs.length} import evals…\n`);

  const results = await pool(runs, 5, async ({ fx, tid, T }) => {
    const name = `${fx.id}__${tid}`;
    try {
      const pdf = await renderToBuffer(<T formData={fx.resume} />);
      fs.writeFileSync(path.join(OUT, `${name}.pdf`), pdf);
      const text = await extract(new Uint8Array(pdf));
      fs.writeFileSync(path.join(OUT, `${name}.txt`), text);
      const t0 = Date.now();
      const out = await parseResumeToProfile(text);
      fs.writeFileSync(
        path.join(OUT, `${name}.json`),
        JSON.stringify(out, null, 2)
      );
      const s = score(fx, out);
      return { name, s, ms: Date.now() - t0, warnings: out.warnings };
    } catch (err) {
      return { name, error: String(err) };
    }
  });

  const cols = [
    'contact',
    'roles',
    'bulletsR',
    'bulletsP',
    'skillsR',
    'skillsP',
    'projects',
    'langs',
    'edu'
  ] as const;
  console.log(
    [
      'run'.padEnd(30),
      ...cols.map((c) => c.padStart(8)),
      '   flags',
      ' summary',
      '    sec'
    ].join('')
  );
  const total = Object.fromEntries(
    cols.map((c) => [c, [0, 0] as Ratio])
  ) as Record<(typeof cols)[number], Ratio>;
  let flags = 0;
  for (const r of results) {
    if ('error' in r) {
      console.log(`${r.name.padEnd(30)} ERROR ${r.error}`);
      continue;
    }
    for (const c of cols) total[c] = add(total[c], r.s[c]);
    flags += r.s.flags;
    console.log(
      [
        r.name.padEnd(30),
        ...cols.map((c) => pct(r.s[c]).padStart(8)),
        String(r.s.flags).padStart(8),
        (r.s.summary === null ? '—' : r.s.summary ? 'exact' : 'DIFF').padStart(
          8
        ),
        (r.ms / 1000).toFixed(1).padStart(7)
      ].join('')
    );
  }
  console.log(
    [
      'TOTAL'.padEnd(30),
      ...cols.map((c) => pct(total[c]).padStart(8)),
      String(flags).padStart(8)
    ].join('')
  );
  console.log(`\nArtifacts (pdf / extracted txt / parsed json): ${OUT}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
