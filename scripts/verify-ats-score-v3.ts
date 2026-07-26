// Standalone verification for ATS score v3 (plan 039): list-only discount,
// writing-quality dimension, JD-frequency emphasis. No test framework — run:
//   pnpm exec esbuild scripts/verify-ats-score-v3.ts --bundle --platform=node \
//     --format=cjs --loader:.md=text --outfile=node_modules/.cache/ats-v3-check.cjs
//   node node_modules/.cache/ats-v3-check.cjs
import {
  scoreAtsMatch,
  buildAtsBreakdown,
  applyKeywordEmphasis,
  mergeKeywordSets,
  demoteSoftSkills,
  requirementChecks
} from '../src/server/services/ats-analysis';
import { hasMetric } from '../src/features/resume/utils/bullet-critique';
import {
  listOnlyTermSet,
  matchedTermSet,
  type AnalyzedKeyword,
  type NormalizedResume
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

// ---- v3.1: gap fixes (metric detection, severity, extraction, requirements) ----

// 15. hasMetric: measurement context counts, bare digits don't.
{
  const yes = [
    'Cut costs 40% year over year',
    'Managed a $2M budget',
    'Improved throughput 3x',
    'Scaled platform to 10k users',
    'Led a team of 8 across two offices',
    'Cut latency from 300ms to 90ms',
    'Ranked top 5 nationally',
    'Supported 100+ enterprise customers'
  ];
  const no = [
    'Used React 18 and TypeScript',
    'Migrated the app to ES6',
    'Graduated in 2023',
    'Built dashboards with Vue 3'
  ];
  yes.forEach((t, i) =>
    assert(hasMetric(t), `15a.${i} metric detected: "${t}"`)
  );
  no.forEach((t, i) =>
    assert(!hasMetric(t), `15b.${i} non-metric digit ignored: "${t}"`)
  );
}

// 16. Quantification dimension uses hasMetric, not /\d/.
{
  const versionOnly = mkResume({
    jobs: [job(['Upgraded the frontend to React 18'])]
  });
  const real = mkResume({ jobs: [job(['Cut costs 40% across the org'])] });
  const q1 = buildAtsBreakdown(versionOnly, '', 'x', 0, 0, 0).breakdown.find(
    (d) => d.key === 'quantification'
  )!;
  const q2 = buildAtsBreakdown(real, '', 'x', 0, 0, 0).breakdown.find(
    (d) => d.key === 'quantification'
  )!;
  assert(q1.score === 0, '16a. version number is not quantified impact');
  assert(q2.score === 100, '16b. real metric earns full quantification');
}

// 17. Writing severity: a single style slip costs half a bullet.
{
  const r = mkResume({
    jobs: [
      job([
        'Led migration of 10 services, cutting deploy time 40%',
        'Successfully delivered the payments migration, cutting costs 40%'
      ])
    ]
  });
  const writing = buildAtsBreakdown(r, '', 'x', 0, 0, 0).breakdown.find(
    (d) => d.key === 'writing'
  )!;
  assert(writing.score === 75, '17. one filler word costs half, not all (75)');
}

// 18. mergeKeywordSets: compact-key dedupe, required wins, aliases union.
{
  const a: AnalyzedKeyword[] = [
    { term: 'React.js', importance: 'required' },
    { term: 'docker', importance: 'preferred' }
  ];
  const b: AnalyzedKeyword[] = [
    { term: 'ReactJS', importance: 'preferred', aliases: ['React'] },
    { term: 'kubernetes', importance: 'required' }
  ];
  const m = mergeKeywordSets(a, b);
  assert(m.length === 3, '18a. React.js/ReactJS collapse to one entry');
  const react = m[0];
  assert(
    react.term === 'React.js' && react.importance === 'required',
    '18b. first-seen term kept, required beats preferred'
  );
  assert(
    (react.aliases ?? []).includes('React'),
    '18c. aliases union across passes'
  );
  assert(
    m[2].term === 'kubernetes',
    '18d. new terms from the second pass appended'
  );
}

// 19. demoteSoftSkills: soft can't be required; hard and uncategorized untouched.
{
  const d = demoteSoftSkills([
    { term: 'communication', importance: 'required', category: 'soft' },
    { term: 'kubernetes', importance: 'required', category: 'hard' },
    { term: 'python', importance: 'required' }
  ]);
  assert(d[0].importance === 'preferred', '19a. required soft skill demoted');
  assert(d[1].importance === 'required', '19b. hard skill untouched');
  assert(
    d[2].importance === 'required',
    '19c. uncategorized (old cache) untouched'
  );
}

// 20. requirementChecks: YoE + degree knockouts (advisory only).
{
  const jr = mkResume({
    jobs: [{ ...job(['x']), dates: '2023 – Present' }]
  });
  const sr = mkResume({
    jobs: [{ ...job(['x']), dates: '2015 – Present' }]
  });
  const yoeJd = 'We need 7+ years of experience building web apps.';
  const warnJr = requirementChecks(yoeJd, jr, 2026);
  const warnSr = requirementChecks(yoeJd, sr, 2026);
  assert(
    warnJr.length === 1 && warnJr[0].includes('7+'),
    '20a. junior resume warned on 7+ years requirement'
  );
  assert(warnSr.length === 0, '20b. sufficient span → no warning');
  assert(
    requirementChecks('Equity vests over 4 years.', jr, 2026).length === 0,
    '20c. bare "N years" (vesting) ignored'
  );
  const degJd = "Bachelor's degree in CS required. 2 years experience.";
  const noEdu = requirementChecks(degJd, jr, 2026);
  assert(
    noEdu.some((w) => w.toLowerCase().includes('bachelor')),
    '20d. missing education warned when JD wants a degree'
  );
  const withEdu = mkResume({
    jobs: [{ ...job(['x']), dates: '2015 – Present' }],
    educations: [{ school: 'MIT', degree: 'BSc', field: 'CS', bullets: [] }]
  });
  assert(
    requirementChecks(degJd, withEdu, 2026).length === 0,
    '20e. degree present → no warning'
  );
}

// 21. listOnlyTermSet: client-side placement mirrors the server's half-credit rule.
{
  const kws: AnalyzedKeyword[] = [
    { term: 'react', importance: 'required' },
    { term: 'kubernetes', importance: 'required', aliases: ['k8s'] },
    { term: 'python', importance: 'required' }
  ];
  const r = mkResume({
    jobs: [job(['Deployed workloads to k8s clusters, cutting costs 30%'])],
    skills: ['react', 'python'],
    tools: ['kubernetes']
  });
  const matched = matchedTermSet(kws, r);
  const listOnly = listOnlyTermSet(kws, r);
  assert(
    matched.has('react') && matched.has('kubernetes') && matched.has('python'),
    '21a. all three terms match somewhere'
  );
  assert(
    listOnly.has('react') && listOnly.has('python'),
    '21b. list-parked terms flagged as list-only'
  );
  assert(
    !listOnly.has('kubernetes'),
    '21c. alias demonstrated in a bullet → NOT list-only (even though the exact term sits in tools)'
  );
}

console.log(
  failed === 0
    ? `ALL PASS (${passed} assertions)`
    : `${failed} FAILED, ${passed} passed`
);
process.exit(failed === 0 ? 0 : 1);
