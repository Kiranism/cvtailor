// Standalone verification for ATS score v3 (plan 039): list-only discount,
// writing-quality dimension, JD-frequency emphasis. No test framework — run:
//   pnpm exec esbuild scripts/verify-ats-score-v3.ts --bundle --platform=node \
//     --format=cjs --loader:.md=text --outfile=node_modules/.cache/ats-v3-check.cjs
//   node node_modules/.cache/ats-v3-check.cjs
import {
  scoreAtsMatch,
  buildAtsBreakdown,
  applyKeywordEmphasis
} from '../src/server/services/ats-analysis';
import type {
  AnalyzedKeyword,
  NormalizedResume
} from '../src/features/resume/utils/ats-match';

let passed = 0;
let failed = 0;
function assert(cond: boolean, name: string) {
  if (cond) passed++;
  else {
    failed++;
    console.error(`FAIL: ${name}`);
  }
}

function mkResume(over: Partial<NormalizedResume> = {}): NormalizedResume {
  return {
    name: 'Test User',
    title: '',
    summary: '',
    jobs: [],
    educations: [],
    projects: [],
    skills: [],
    tools: [],
    languages: [],
    ...over
  };
}

function job(bullets: string[]) {
  return {
    title: 'Engineer',
    employer: 'Acme',
    location: '',
    dates: '',
    bullets
  };
}

const req = (term: string): AnalyzedKeyword => ({
  term,
  importance: 'required'
});

// 1. v2 compat: no narrative/lists split → full credit.
{
  const r = scoreAtsMatch([req('react')], 'built apps with react');
  assert(r.score === 100, '1. v2 compat: full credit without placement split');
}

// 2. List-only discount: required keyword only in lists → 50, listed in listOnly.
{
  const narrative = 'Led team delivering web apps';
  const lists = 'Skills: react';
  const r = scoreAtsMatch(
    [req('react')],
    `${narrative}\n${lists}`,
    narrative,
    lists
  );
  assert(r.score === 50, '2a. list-only keyword earns half credit');
  assert(
    r.listOnly.length === 1 && r.listOnly[0] === 'react',
    '2b. listOnly reports the term'
  );
  // 5. matchedKeywords semantics preserved.
  assert(
    r.matchedKeywords.includes('react') && r.missingKeywords.length === 0,
    '5. list-only keyword still counts as matched'
  );
}

// 3. Narrative match → full credit, empty listOnly.
{
  const narrative = 'Built react apps for enterprise clients';
  const lists = 'Skills: communication';
  const r = scoreAtsMatch(
    [req('react')],
    `${narrative}\n${lists}`,
    narrative,
    lists
  );
  assert(r.score === 100, '3a. narrative match earns full credit');
  assert(r.listOnly.length === 0, '3b. listOnly empty for narrative match');
}

// 4. Mixed: one narrative + one list-only → 75.
{
  const narrative = 'Built react apps for clients';
  const lists = 'Skills: typescript';
  const r = scoreAtsMatch(
    [req('react'), req('typescript')],
    `${narrative}\n${lists}`,
    narrative,
    lists
  );
  assert(r.score === 75, '4. mixed placement averages to 75');
}

// 6. Breakdown shape: 6 dimensions, fixed order, weights sum to 1.
{
  const { breakdown, overall } = buildAtsBreakdown(
    mkResume(),
    'Frontend Engineer',
    'text',
    80,
    8,
    10
  );
  const keys = breakdown.map((d) => d.key).join(',');
  assert(
    keys === 'keywords,quantification,writing,title,sections,length',
    '6a. six dimensions in stable order'
  );
  const sum = breakdown.reduce((s, d) => s + d.weight, 0);
  assert(Math.abs(sum - 1.0) < 1e-9, '6b. weights sum to 1.0');
  assert(overall === 46, '6c. blended overall for the fixture is 46');
}

// 7. Writing: single clean bullet → 100.
{
  const r = mkResume({
    jobs: [job(['Led migration of 10 services, cutting deploy time 40%'])]
  });
  const { breakdown } = buildAtsBreakdown(r, '', 'x', 0, 0, 0);
  const writing = breakdown.find((d) => d.key === 'writing')!;
  assert(writing.score === 100, '7. clean bullet scores 100 on writing');
}

// 8. Writing: weak-start bullet flagged → 50 of 2.
{
  const r = mkResume({
    jobs: [
      job([
        'Led migration of 10 services, cutting deploy time 40%',
        'Responsible for testing'
      ])
    ]
  });
  const { breakdown } = buildAtsBreakdown(r, '', 'x', 0, 0, 0);
  const writing = breakdown.find((d) => d.key === 'writing')!;
  assert(writing.score === 50, '8. weak-start bullet halves writing score');
}

// 9. no-metric-only bullet is NOT a writing problem (quantification owns it).
{
  const r = mkResume({
    jobs: [job(['Shipped the new onboarding flow to production users'])]
  });
  const { breakdown } = buildAtsBreakdown(r, '', 'x', 0, 0, 0);
  const writing = breakdown.find((d) => d.key === 'writing')!;
  const quant = breakdown.find((d) => d.key === 'quantification')!;
  assert(
    writing.score === 100,
    '9a. no-metric-only bullet stays clean for writing'
  );
  assert(quant.score === 0, '9b. quantification still punishes it');
}

// 10. No bullets → writing 0.
{
  const { breakdown } = buildAtsBreakdown(mkResume(), '', 'x', 0, 0, 0);
  const writing = breakdown.find((d) => d.key === 'writing')!;
  assert(writing.score === 0, '10. no bullets → writing 0');
}

// 11. Promotion: preferred term repeated 3× in JD → required; 2× → stays.
{
  const kw: AnalyzedKeyword[] = [
    { term: 'kubernetes', importance: 'preferred' }
  ];
  const jd3 =
    'we use kubernetes daily, kubernetes clusters, kubernetes at scale';
  const jd2 = 'we use kubernetes daily and kubernetes clusters';
  const r3 = applyKeywordEmphasis(kw, jd3, 'no mention here');
  const r2 = applyKeywordEmphasis(kw, jd2, 'no mention here');
  assert(
    r3.keywords[0].importance === 'required',
    '11a. 3× JD mention promotes preferred → required'
  );
  assert(
    r2.keywords[0].importance === 'preferred',
    '11b. 2× JD mention does not promote'
  );
}

// 12. Reinforce: emphasized term matched exactly once → reinforced; 2× or 0× → not.
{
  const kw: AnalyzedKeyword[] = [
    { term: 'kubernetes', importance: 'required' }
  ];
  const jd = 'kubernetes kubernetes kubernetes';
  const once = applyKeywordEmphasis(
    kw,
    jd,
    'Managed kubernetes clusters for the platform'
  );
  const twice = applyKeywordEmphasis(
    kw,
    jd,
    'kubernetes here and kubernetes there'
  );
  const never = applyKeywordEmphasis(kw, jd, 'no container platform named');
  assert(
    once.reinforce.length === 1 &&
      once.reinforce[0].term === 'kubernetes' &&
      once.reinforce[0].jdCount === 3 &&
      once.reinforce[0].resumeCount === 1,
    '12a. single resume mention of emphasized term → reinforce'
  );
  assert(
    twice.reinforce.length === 0,
    '12b. 2+ resume mentions → no reinforce'
  );
  assert(never.reinforce.length === 0, '12c. missing term → no reinforce');
}

// 13. Idempotence: applying emphasis twice changes nothing.
{
  const kw: AnalyzedKeyword[] = [
    { term: 'kubernetes', importance: 'preferred' },
    { term: 'docker', importance: 'required' }
  ];
  const jd = 'kubernetes kubernetes kubernetes docker';
  const resume = 'Managed kubernetes and docker';
  const one = applyKeywordEmphasis(kw, jd, resume);
  const two = applyKeywordEmphasis(one.keywords, jd, resume);
  const shape = (l: AnalyzedKeyword[]) =>
    JSON.stringify(l.map((k) => [k.term, k.importance]));
  assert(
    shape(one.keywords) === shape(two.keywords),
    '13. emphasis is idempotent'
  );
}

// 14. Calibration sanity: all-list-only scores strictly below all-narrative.
{
  const kws = [req('react'), req('python'), req('docker')];
  const listsA = 'Skills: react, python, docker';
  const narrA = 'Led delivery of enterprise projects';
  const a = scoreAtsMatch(kws, `${narrA}\n${listsA}`, narrA, listsA);
  const narrB = 'Built react and python services deployed on docker';
  const listsB = 'Skills: communication';
  const b = scoreAtsMatch(kws, `${narrB}\n${listsB}`, narrB, listsB);
  assert(
    a.score < b.score,
    `14. list-only resume (${a.score}) scores below demonstrated resume (${b.score})`
  );
}

console.log(
  failed === 0
    ? `ALL PASS (${passed} assertions)`
    : `${failed} FAILED, ${passed} passed`
);
process.exit(failed === 0 ? 0 : 1);
