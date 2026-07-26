import { generateJsonContent } from './ai-model';
import { ATS_ANALYSIS_GUIDANCE } from './resume-skills';
import {
  critiqueResume,
  hasMetric
} from '@/features/resume/utils/bullet-critique';
import {
  buildMatchIndex,
  indexHasTerm,
  listText,
  narrativeText,
  resumeToPlainText,
  termCount,
  tokenize,
  type AnalyzedKeyword,
  type NormalizedResume
} from '@/features/resume/utils/ats-match';

// The pure matching core (normalization, n-gram matcher) lives in
// features/resume/utils/ats-match.ts so the client's verify-after-apply check
// uses the exact same logic. Re-exported here for the router and tests.
export {
  buildMatchIndex,
  indexHasTerm,
  normalizeResumeInput,
  resumeToPlainText,
  stripHtml
} from '@/features/resume/utils/ats-match';
export type {
  AnalyzedKeyword,
  MatchIndex,
  NormalizedResume
} from '@/features/resume/utils/ats-match';

const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

// Stable hash of the JD, guarding the persisted keyword set: reused while the
// JD is unchanged, invalidated the moment it differs.
export function hashJd(jobTitle: string, jobDescription: string): string {
  const s = `${jobTitle}\n${jobDescription}`;
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

// Parse a model keyword list: the classified shape ({term, importance,
// aliases, present}) or a bare string list (loose output) — bare strings
// default to "required".
function parseKeywordList(raw: unknown): AnalyzedKeyword[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((k): AnalyzedKeyword | null => {
      if (typeof k === 'string') {
        return { term: k, importance: 'required', aliases: [] };
      }
      if (k && typeof k === 'object' && 'term' in k) {
        const obj = k as {
          term?: unknown;
          importance?: unknown;
          aliases?: unknown;
          present?: unknown;
        };
        const obj2 = obj as { category?: unknown };
        return {
          term: String(obj.term ?? ''),
          importance: obj.importance === 'preferred' ? 'preferred' : 'required',
          category:
            obj2.category === 'soft' || obj2.category === 'cert'
              ? obj2.category
              : 'hard',
          aliases: arr(obj.aliases)
            .map((a) => String(a).trim())
            .filter(Boolean)
            .slice(0, 3),
          present: obj.present === true
        };
      }
      return null;
    })
    .filter((k): k is AnalyzedKeyword => k !== null && k.term.trim() !== '');
}

const EXTRACTION_TASK = `Extract 12-20 keywords a resume must contain to pass ATS screening — hard skills, technologies, tools, methodologies, certifications, concrete qualifications (prefer specific screenable terms over generic soft skills). Every term must appear VERBATIM in the job description. Classify EACH as "required" (must-have/critical: under Requirements, "must have", "X years", or repeated) or "preferred" (nice-to-have: "a plus", "preferred", mentioned once). Also classify each keyword's "category": "hard" (technology, tool, methodology, domain expertise), "soft" (interpersonal or behavioral trait), or "cert" (certification or license). For each keyword also list up to 3 "aliases": alternate literal spellings an ATS search would accept as the SAME thing — acronym ↔ expansion ("CI/CD" ↔ "continuous integration"), product-name variants ("React.js" ↔ "React") — NOT broader concepts.`;

// Union-merge two extraction passes, keyed by the compact token join so
// "React.js" and "ReactJS" collapse into one entry. On conflict, "required"
// beats "preferred", aliases union (capped at 3), and a present-flag from
// either side sticks. Exported for unit testing.
export function mergeKeywordSets(
  a: AnalyzedKeyword[],
  b: AnalyzedKeyword[]
): AnalyzedKeyword[] {
  const byKey = new Map<string, AnalyzedKeyword>();
  for (const k of [...a, ...b]) {
    const key = tokenize(k.term).join('');
    if (!key) continue;
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, { ...k, aliases: [...(k.aliases ?? [])] });
      continue;
    }
    if (prev.importance === 'preferred' && k.importance === 'required') {
      prev.importance = 'required';
    }
    for (const al of k.aliases ?? []) {
      const alKey = tokenize(al).join('');
      if (!alKey || alKey === key) continue;
      const aliases = prev.aliases ?? (prev.aliases = []);
      const have = aliases.some((x) => tokenize(x).join('') === alKey);
      if (!have && aliases.length < 3) aliases.push(al);
    }
    if (k.present) prev.present = true;
  }
  return [...byKey.values()];
}

// Soft skills never gate an ATS search the way hard skills do (Jobscan weighs
// them far lower). A soft-categorized term can't be "required" on its own —
// though frequency emphasis may still re-promote one the JD genuinely hammers.
// Idempotent; old cached sets without categories pass through untouched.
export function demoteSoftSkills(
  keywords: AnalyzedKeyword[]
): AnalyzedKeyword[] {
  return keywords.map((k) =>
    k.category === 'soft' && k.importance === 'required'
      ? { ...k, importance: 'preferred' as const }
      : k
  );
}

// One-time JD keyword extraction, run at resume creation (in parallel with
// content generation, so it adds no latency). This is the ONLY place a keyword
// set should normally be born — analyses consume the persisted set, keeping
// the gap list identical from the very first analysis. One pass is normally
// enough (a healthy JD yields 12+ terms); only a THIN first draw triggers a
// second pass, union-merged so good terms from both survive — the old
// pick-the-longer-list retry threw half of them away. Never throws: total
// failure returns [] (the analysis-time fallback extraction then covers it).
export async function extractJdKeywords(
  jobTitle: string,
  jobDescription: string
): Promise<AnalyzedKeyword[]> {
  const prompt = `You are an ATS keyword analyst. Follow the Resume ATS Optimizer criteria in the reference guidance below.

JOB TITLE: ${jobTitle}

JOB DESCRIPTION:
${jobDescription}

${ATS_ANALYSIS_GUIDANCE}

${EXTRACTION_TASK}

Return ONLY this JSON object and nothing else:
{
  "keywords": [{"term": "React", "importance": "required", "category": "hard", "aliases": ["React.js"]}, ...]
}
List required keywords first.`;

  const attempt = async (): Promise<AnalyzedKeyword[]> => {
    try {
      const raw = await generateJsonContent(prompt);
      let parsed: { keywords?: unknown } = {};
      try {
        parsed = JSON.parse(raw);
      } catch {
        parsed = {};
      }
      return filterKeywordsToJd(
        parseKeywordList(parsed.keywords),
        `${jobTitle}\n${jobDescription}`
      );
    } catch (err) {
      console.error('JD keyword extraction attempt failed:', err);
      return [];
    }
  };

  let merged = await attempt();
  if (merged.length < 12) {
    // Thin draw — one more pass, merged. Sequential is fine: extraction runs
    // alongside the far slower content-generation call, so this stays
    // invisible to the user.
    merged = mergeKeywordSets(merged, await attempt());
  }
  merged = demoteSoftSkills(merged);
  // Required first, capped — a runaway union shouldn't dilute the denominator.
  merged.sort((x, y) =>
    x.importance === y.importance ? 0 : x.importance === 'required' ? -1 : 1
  );
  return merged.slice(0, 22);
}

// ---------------------------------------------------------------------------
// Keyword scoring (60% of the blended score)
// ---------------------------------------------------------------------------

const PREFERRED_WEIGHT = 0.4;
const STUFFING_THRESHOLD = 6;
// A keyword that appears ONLY in the skills/tools lists — never demonstrated
// in a summary/experience/project line — earns half credit. Real screeners
// (and Jobscan/Resume Worded) discount bare list mentions; this is the main
// fix for generated resumes scoring high on a stuffed skills list.
const LIST_ONLY_CREDIT = 0.5;

export function scoreAtsMatch(
  keywords: AnalyzedKeyword[],
  fullText: string,
  narrative?: string,
  lists?: string
): {
  matchedKeywords: string[];
  missingKeywords: string[];
  missingRequired: string[];
  missingPreferred: string[];
  // Matched only via an alias — the exact JD term itself is absent.
  aliasMatched: string[];
  // Literally missing (term + aliases), but the model judged the resume covers
  // it semantically — "add the exact term" guidance, never score credit.
  synonymCovered: string[];
  // Matched, but only in the skills/tools lists — never demonstrated in a
  // summary/experience/project line.
  listOnly: string[];
  stuffed: { term: string; count: number }[];
  score: number;
} {
  const fullIdx = buildMatchIndex(fullText);
  const narrativeIdx = narrative ? buildMatchIndex(narrative) : null;
  const listIdx = lists ? buildMatchIndex(lists) : null;

  const seen = new Set<string>();
  const unique: AnalyzedKeyword[] = [];
  for (const k of keywords) {
    const term = (k?.term ?? '').trim();
    const key = tokenize(term).join('');
    if (!key || seen.has(key)) continue;
    seen.add(key);
    unique.push({
      term,
      importance: k.importance === 'preferred' ? 'preferred' : 'required',
      aliases: (k.aliases ?? [])
        .map((a) => String(a).trim())
        .filter((a) => a && tokenize(a).join('') !== key)
        .slice(0, 3),
      present: k.present === true
    });
  }
  // Required first (Resume ATS Optimizer lists must-haves first).
  unique.sort((a, b) =>
    a.importance === b.importance ? 0 : a.importance === 'required' ? -1 : 1
  );

  const matchedKeywords: string[] = [];
  const missingKeywords: string[] = [];
  const missingRequired: string[] = [];
  const missingPreferred: string[] = [];
  const aliasMatched: string[] = [];
  const synonymCovered: string[] = [];
  const listOnly: string[] = [];
  const stuffed: { term: string; count: number }[] = [];
  let reqTotal = 0;
  let reqMatched = 0;
  let prefTotal = 0;
  let prefMatched = 0;

  for (const kw of unique) {
    const exact = indexHasTerm(kw.term, fullIdx);
    const viaAlias =
      !exact && (kw.aliases ?? []).some((a) => indexHasTerm(a, fullIdx));
    const matched = exact || viaAlias;

    // Placement: matched only in the flat lists → discounted credit. When the
    // caller didn't split narrative/lists, every match earns full credit.
    let isListOnly = false;
    if (matched && narrativeIdx && listIdx) {
      const forms = [kw.term, ...(kw.aliases ?? [])];
      const inNarrative = forms.some((f) => indexHasTerm(f, narrativeIdx));
      const inLists = forms.some((f) => indexHasTerm(f, listIdx));
      isListOnly = !inNarrative && inLists;
      if (isListOnly) listOnly.push(kw.term);
    }
    const credit = matched ? (isListOnly ? LIST_ONLY_CREDIT : 1) : 0;

    if (kw.importance === 'required') {
      reqTotal++;
      if (matched) reqMatched += credit;
      else missingRequired.push(kw.term);
    } else {
      prefTotal++;
      if (matched) prefMatched += credit;
      else missingPreferred.push(kw.term);
    }
    (matched ? matchedKeywords : missingKeywords).push(kw.term);
    if (viaAlias) aliasMatched.push(kw.term);
    if (!matched && kw.present === true) synonymCovered.push(kw.term);

    if (exact) {
      const count = termCount(kw.term, fullIdx);
      if (count >= STUFFING_THRESHOLD) stuffed.push({ term: kw.term, count });
    }
  }

  const numerator = reqMatched + PREFERRED_WEIGHT * prefMatched;
  const denominator = reqTotal + PREFERRED_WEIGHT * prefTotal;
  const score =
    denominator === 0 ? 0 : Math.round((numerator / denominator) * 100);
  return {
    matchedKeywords,
    missingKeywords,
    missingRequired,
    missingPreferred,
    aliasMatched,
    synonymCovered,
    listOnly,
    stuffed,
    score
  };
}

// Deterministically drop extracted keywords that don't literally appear in the
// JD — the model occasionally "extracts" a term the JD never says, which
// poisons the denominator with an unmatchable requirement. Falls back to the
// full list if validation would leave too few (heavily paraphrased JDs).
export function filterKeywordsToJd(
  keywords: AnalyzedKeyword[],
  jdText: string
): AnalyzedKeyword[] {
  const jdIdx = buildMatchIndex(jdText);
  const kept = keywords.filter((k) => indexHasTerm(k.term, jdIdx));
  // Keep the validated list when a solid majority survives; if validation
  // guts the list, the JD is paraphrase-heavy — trust the model instead.
  return kept.length >= Math.max(3, Math.ceil(keywords.length / 2))
    ? kept
    : keywords;
}

// A JD that says a term 3+ times is telling you what it screens for.
const EMPHASIS_MIN_JD_COUNT = 3;

// Frequency pass over the keyword set (Jobscan-style): a "preferred" term the
// JD repeats EMPHASIS_MIN_JD_COUNT+ times is promoted to "required" for
// scoring, and a matched emphasized term the resume mentions only once is
// surfaced for reinforcement. Pure and idempotent — safe to re-run on cached
// keyword sets every analysis.
export function applyKeywordEmphasis(
  keywords: AnalyzedKeyword[],
  jdText: string,
  resumeText: string
): {
  keywords: AnalyzedKeyword[];
  reinforce: { term: string; jdCount: number; resumeCount: number }[];
} {
  const jdIdx = buildMatchIndex(jdText);
  const resumeIdx = buildMatchIndex(resumeText);
  const reinforce: { term: string; jdCount: number; resumeCount: number }[] =
    [];
  const out = keywords.map((k) => {
    const jdCount = termCount(k.term, jdIdx);
    const promoted =
      k.importance === 'preferred' && jdCount >= EMPHASIS_MIN_JD_COUNT;
    const resumeCount = termCount(k.term, resumeIdx);
    if (
      jdCount >= EMPHASIS_MIN_JD_COUNT &&
      resumeCount === 1 &&
      indexHasTerm(k.term, resumeIdx)
    ) {
      reinforce.push({ term: k.term, jdCount, resumeCount });
    }
    return promoted ? { ...k, importance: 'required' as const } : k;
  });
  reinforce.sort((a, b) => b.jdCount - a.jdCount);
  return { keywords: out, reinforce: reinforce.slice(0, 3) };
}

// Deterministic JD requirement checks — advisory diagnostics, never scored:
// years-of-experience and degree requirements are screenable knockouts real
// ATSes filter on, but parsing free-form date/degree fields is too fuzzy to
// bet score points on, so these warn instead of weigh. Exported for testing
// (nowYear injectable).
export function requirementChecks(
  jdText: string,
  resume: NormalizedResume,
  nowYear = new Date().getFullYear()
): string[] {
  const out: string[] = [];

  // "5+ years" or "N years ... experience" — bare "N years" (vesting, tenure
  // trivia) doesn't count.
  const yoeRequired = [
    ...jdText.matchAll(/(\d{1,2})\s*(\+)?\s*(?:years?|yrs?)\b([^.\n]{0,60})/gi)
  ]
    .filter((m) => m[2] === '+' || /experien|exp\b/i.test(m[3] ?? ''))
    .map((m) => Number(m[1]))
    .filter((n) => n >= 1 && n <= 20)
    .reduce((max, n) => Math.max(max, n), 0);

  if (yoeRequired > 0 && resume.jobs.length > 0) {
    let minStart = Infinity;
    let maxEnd = -Infinity;
    for (const j of resume.jobs) {
      const years = [...j.dates.matchAll(/\b(?:19|20)\d{2}\b/g)].map((m) =>
        Number(m[0])
      );
      if (years.length === 0) continue;
      minStart = Math.min(minStart, ...years);
      maxEnd = Math.max(maxEnd, ...years);
      if (/\b(?:present|current|now)\b/i.test(j.dates)) {
        maxEnd = Math.max(maxEnd, nowYear);
      }
    }
    if (Number.isFinite(minStart) && maxEnd >= minStart) {
      const span = Math.max(maxEnd - minStart, 1);
      if (span < yoeRequired) {
        out.push(
          `The JD asks for ${yoeRequired}+ years of experience but your dated roles span about ${span} year${span === 1 ? '' : 's'} — make every role's dates explicit and address the gap head-on in your summary.`
        );
      }
    }
  }

  const degree = /\b(bachelor'?s?|master'?s?|ph\.?d|doctorate|mba)\b/i.exec(
    jdText
  )?.[1];
  if (degree) {
    const hasDegree = resume.educations.some(
      (e) => e.degree.trim() || e.field.trim() || e.school.trim()
    );
    if (!hasDegree) {
      out.push(
        `The JD asks for a ${degree} — your education section is empty; add your degree (or closest equivalent) so the requirement isn't screened as missing.`
      );
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Blended multi-dimension score
// ---------------------------------------------------------------------------

export type AtsDimension = {
  key:
    | 'keywords'
    | 'quantification'
    | 'title'
    | 'sections'
    | 'length'
    | 'writing';
  label: string;
  score: number; // 0-100
  weight: number; // fraction of the overall score
  detail: string;
};

export type AtsReport = {
  score: number; // blended overall
  keywordScore: number;
  breakdown: AtsDimension[];
  matchedKeywords: string[];
  missingKeywords: string[];
  missingRequired: string[];
  missingPreferred: string[];
  rationale: string;
  suggestions: string[];
};

const TITLE_STOPWORDS = new Set([
  'a',
  'an',
  'the',
  'of',
  'and',
  'or',
  'for',
  'in',
  'to',
  'with',
  'at',
  'on'
]);

function titleDimension(jdTitle: string, r: NormalizedResume): AtsDimension {
  const wanted = tokenize(jdTitle).filter((t) => !TITLE_STOPWORDS.has(t));
  const titlesIdx = buildMatchIndex(
    [r.title, ...r.jobs.map((j) => j.title)].filter(Boolean).join('\n')
  );
  if (wanted.length === 0) {
    return {
      key: 'title',
      label: 'Title match',
      score: 100,
      weight: 0.08,
      detail: 'No target job title set.'
    };
  }
  const hit = wanted.filter((t) => indexHasTerm(t, titlesIdx)).length;
  const score = Math.round((hit / wanted.length) * 100);
  return {
    key: 'title',
    label: 'Title match',
    score,
    weight: 0.08,
    detail: `${hit} of ${wanted.length} words from "${jdTitle.trim()}" appear in your titles.`
  };
}

function quantificationDimension(r: NormalizedResume): {
  dim: AtsDimension;
  quantified: number;
  bulletCount: number;
} {
  const bullets = [
    ...r.jobs.flatMap((j) => j.bullets),
    ...r.projects.flatMap((p) => p.bullets)
  ];
  // hasMetric, not /\d/: "React 18" and "class of 2023" must not count as
  // quantified impact.
  const quantified = bullets.filter((b) => hasMetric(b)).length;
  // 50%+ of bullets carrying a metric = full marks (Resume Quantifier bar).
  const score =
    bullets.length === 0
      ? 0
      : Math.min(100, Math.round((quantified / bullets.length / 0.5) * 100));
  return {
    dim: {
      key: 'quantification',
      label: 'Quantified impact',
      score,
      weight: 0.12,
      detail: `${quantified} of ${bullets.length} experience/project bullets carry a real metric (%, $, scale, time).`
    },
    quantified,
    bulletCount: bullets.length
  };
}

// Writing quality: fraction of bullets free of style issues (weak starts,
// passive voice, clichés, filler, pronouns, bad length). 'no-metric' is
// deliberately excluded — the quantification dimension already scores it, and
// double-counting would punish the same gap twice. Summary style issues and
// repeated bullet openers stay un-scored; they feed the chat's "Review
// writing" flow instead.
function writingDimension(r: NormalizedResume): AtsDimension {
  const report = critiqueResume(r);
  // Severity-weighted: one style slip costs half a bullet, two or more cost
  // the whole bullet — a single filler word shouldn't grade like a train
  // wreck of weak-start + passive + cliché.
  let penalty = 0;
  let styleFlagged = 0;
  for (const b of report.flagged) {
    const styleCount = b.issues.filter((i) => i.type !== 'no-metric').length;
    if (styleCount === 0) continue;
    styleFlagged++;
    penalty += styleCount === 1 ? 0.5 : 1;
  }
  const total = report.totalBullets;
  const clean = total - styleFlagged;
  const score = total === 0 ? 0 : Math.round(((total - penalty) / total) * 100);
  return {
    key: 'writing',
    label: 'Writing quality',
    score,
    weight: 0.12,
    detail: `${clean} of ${total} bullets are free of weak starts, passive voice, clichés, filler, and length issues.`
  };
}

function sectionsDimension(r: NormalizedResume): AtsDimension {
  const checks: [boolean, string][] = [
    [r.summary.trim().length >= 30, 'summary'],
    [r.jobs.length >= 1, 'experience'],
    [r.educations.length >= 1, 'education'],
    [r.skills.length + r.tools.length >= 3, 'skills']
  ];
  const missing = checks.filter(([ok]) => !ok).map(([, name]) => name);
  const score = Math.round(
    (checks.filter(([ok]) => ok).length / checks.length) * 100
  );
  return {
    key: 'sections',
    label: 'Core sections',
    score,
    weight: 0.08,
    detail: missing.length
      ? `Missing or thin: ${missing.join(', ')}.`
      : 'Summary, experience, education, and skills all present.'
  };
}

function lengthDimension(plainText: string): AtsDimension {
  const words = tokenize(plainText).length;
  const score =
    words >= 400 && words <= 800
      ? 100
      : (words >= 250 && words < 400) || (words > 800 && words <= 1100)
        ? 70
        : 40;
  return {
    key: 'length',
    label: 'Length',
    score,
    weight: 0.05,
    detail: `${words} words (400–800 is the sweet spot).`
  };
}

// Assemble the five weighted dimensions and the blended overall score.
// Exported for unit testing (analyzeResumeAts needs a live model).
export function buildAtsBreakdown(
  resume: NormalizedResume,
  jobTitle: string,
  plainText: string,
  kwScore: number,
  kwMatched: number,
  kwTotal: number
): {
  breakdown: AtsDimension[];
  overall: number;
  quantified: number;
  bulletCount: number;
} {
  const keywordsDim: AtsDimension = {
    key: 'keywords',
    label: 'Keyword match',
    score: kwScore,
    weight: 0.55,
    detail: `${kwMatched} of ${kwTotal} JD terms found (required terms weigh 2.5× preferred).`
  };
  const quant = quantificationDimension(resume);
  const breakdown: AtsDimension[] = [
    keywordsDim,
    quant.dim,
    writingDimension(resume),
    titleDimension(jobTitle, resume),
    sectionsDimension(resume),
    lengthDimension(plainText)
  ];
  const overall = Math.round(
    breakdown.reduce((sum, d) => sum + d.score * d.weight, 0)
  );
  return {
    breakdown,
    overall,
    quantified: quant.quantified,
    bulletCount: quant.bulletCount
  };
}

// ---------------------------------------------------------------------------
// Full analysis
// ---------------------------------------------------------------------------

export async function analyzeResumeAts(input: {
  jobTitle: string;
  jobDescription: string;
  resume: NormalizedResume;
  // A previously-extracted keyword set for this JD. When provided the model
  // REUSES it (only re-judging presence + suggestions), so the gap list stays
  // stable across analyses instead of drifting on every call.
  cachedKeywords?: AnalyzedKeyword[] | null;
}): Promise<AtsReport & { keywords: AnalyzedKeyword[] }> {
  const plainText = resumeToPlainText(input.resume);
  const cached =
    Array.isArray(input.cachedKeywords) && input.cachedKeywords.length > 0
      ? input.cachedKeywords
      : null;

  const keywordTask = cached
    ? `Use EXACTLY this fixed keyword list — do NOT add, drop, or rename any (keep each "aliases" list as given):
${JSON.stringify(
  cached.map((k) => ({
    term: k.term,
    importance: k.importance,
    aliases: k.aliases ?? []
  }))
)}
For each keyword set "present" to whether the RESUME already demonstrates it, counting synonyms/equivalents (e.g. "continuous integration" satisfies "CI/CD", "led a team" satisfies "leadership").`
    : `${EXTRACTION_TASK} Set "present" to whether the RESUME already demonstrates it, counting synonyms/equivalents.`;

  const prompt = `You are an ATS keyword analyst. Follow the Resume ATS Optimizer criteria in the reference guidance below.

JOB TITLE: ${input.jobTitle}

JOB DESCRIPTION:
${input.jobDescription}

RESUME:
${plainText}

${ATS_ANALYSIS_GUIDANCE}

${keywordTask}

Return ONLY this JSON object and nothing else:
{
  "keywords": [{"term": "React", "importance": "required", "category": "hard", "aliases": ["React.js"], "present": true}, ...],
  "suggestions": ["3-4 concrete edits that would raise the match; each must be ONE self-contained instruction naming the target section (summary, skills, or a specific job/project) and the exact keywords or text to add"]
}
List required keywords first.`;

  const raw = await generateJsonContent(prompt);
  let parsed: { keywords?: unknown; suggestions?: unknown } = {};
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = {};
  }

  let keywords: AnalyzedKeyword[] = parseKeywordList(parsed.keywords);

  // Freshly-extracted keywords must literally appear in the JD (cached sets
  // were validated when first extracted).
  if (!cached && keywords.length > 0) {
    keywords = filterKeywordsToJd(
      keywords,
      `${input.jobTitle}\n${input.jobDescription}`
    );
  }

  // Soft-categorized terms can't be required on their own (idempotent; the
  // frequency emphasis below may re-promote one the JD genuinely hammers).
  keywords = demoteSoftSkills(keywords);

  // Frequency emphasis: JD-repeated "preferred" terms score as required, and
  // matched-but-only-mentioned-once emphasized terms get a reinforcement hint.
  const emphasis = applyKeywordEmphasis(
    keywords,
    `${input.jobTitle}\n${input.jobDescription}`,
    plainText
  );
  keywords = emphasis.keywords;

  const llmSuggestions = Array.isArray(parsed.suggestions)
    ? parsed.suggestions.map((x) => String(x).trim()).filter(Boolean)
    : [];

  const kw = scoreAtsMatch(
    keywords,
    plainText,
    narrativeText(input.resume),
    listText(input.resume)
  );

  // ----- blended score -----
  const { breakdown, overall, quantified, bulletCount } = buildAtsBreakdown(
    input.resume,
    input.jobTitle,
    plainText,
    kw.score,
    kw.matchedKeywords.length,
    kw.matchedKeywords.length + kw.missingKeywords.length
  );

  // ----- suggestions: exact-term hints, then LLM edits, then diagnostics -----
  const hints: string[] = [];
  if (kw.aliasMatched.length > 0) {
    hints.push(
      `Swap in the exact JD wording for: ${kw.aliasMatched
        .slice(0, 6)
        .join(
          ', '
        )} — you match via an equivalent term, but the verbatim keyword is what every ATS search hits.`
    );
  }
  if (kw.synonymCovered.length > 0) {
    hints.push(
      `Use the EXACT job-description terms for these — your resume covers them with related wording, but an ATS matches literally: ${kw.synonymCovered
        .slice(0, 6)
        .join(', ')}.`
    );
  }
  if (emphasis.reinforce.length > 0) {
    hints.push(
      `The JD emphasizes ${emphasis.reinforce
        .map((r) => `${r.term} (${r.jdCount}× in the JD)`)
        .join(
          ', '
        )} — each appears only once in your resume; work it into one more bullet or the summary.`
    );
  }

  // Requirement knockouts (YoE, degree) lead the ENTIRE suggestion list —
  // they're the checks most likely to end a candidacy before keywords matter,
  // so they must never be buried under wording hints or trimmed by the cap.
  const knockouts = requirementChecks(
    `${input.jobTitle}\n${input.jobDescription}`,
    input.resume
  );

  const diagnostics: string[] = [];
  if (kw.listOnly.length > 0) {
    diagnostics.push(
      `Demonstrate these in an experience or project bullet — right now they only appear in your skills list: ${kw.listOnly
        .slice(0, 5)
        .join(', ')}.`
    );
  }
  const quantDim = breakdown.find((d) => d.key === 'quantification')!;
  if (bulletCount > 0 && quantDim.score < 70) {
    diagnostics.push(
      `Only ${quantified} of ${bulletCount} bullets include a number — quantify impact (%, $, users, time saved, scale).`
    );
  }
  const writingDim = breakdown.find((d) => d.key === 'writing')!;
  if (bulletCount > 0 && writingDim.score < 70) {
    diagnostics.push(
      `Tighten your bullet writing — ${writingDim.detail} Use "Review writing" in the chat for per-bullet rewrites.`
    );
  }
  const titleDim = breakdown.find((d) => d.key === 'title')!;
  if (titleDim.score < 100 && input.jobTitle.trim()) {
    diagnostics.push(
      `Mirror the target job title where truthful: the JD says "${input.jobTitle.trim()}"${
        input.resume.title
          ? ` but your resume title reads "${input.resume.title}"`
          : ' and your resume has no title'
      }.`
    );
  }
  const lengthDim = breakdown.find((d) => d.key === 'length')!;
  if (lengthDim.score < 100) {
    diagnostics.push(`Adjust length: ${lengthDim.detail}`);
  }
  for (const s of kw.stuffed.slice(0, 2)) {
    diagnostics.push(
      `"${s.term}" appears ${s.count}× — vary the wording so it doesn't read as keyword stuffing.`
    );
  }

  const fallback =
    kw.missingRequired.length > 0
      ? [
          `Add these missing required keywords where they fit your background: ${kw.missingRequired
            .slice(0, 8)
            .join(', ')}.`
        ]
      : [];
  // Knockouts → exact-term hints → model edits → diagnostics, capped so the
  // report reads as a priority list instead of a wall.
  const suggestions = [
    ...knockouts,
    ...hints,
    ...(llmSuggestions.length > 0 ? llmSuggestions.slice(0, 4) : fallback),
    ...diagnostics.slice(0, 4)
  ].slice(0, 8);

  const total = kw.matchedKeywords.length + kw.missingKeywords.length;
  const band =
    overall >= 90
      ? 'excellent'
      : overall >= 75
        ? 'strong'
        : overall >= 60
          ? 'good'
          : overall >= 50
            ? 'a stretch'
            : 'needs work';
  const rationale =
    total === 0
      ? 'Could not extract keywords from the job description — add a job description to get an ATS match score.'
      : `Overall ${overall}/100 (${band}; aim for 80+). Keyword match is 60% of the score — you hit ${kw.matchedKeywords.length} of ${total} JD terms — blended with quantified impact, title match, core sections, and length (see breakdown).`;

  return {
    score: overall,
    keywordScore: kw.score,
    breakdown,
    matchedKeywords: kw.matchedKeywords,
    missingKeywords: kw.missingKeywords,
    missingRequired: kw.missingRequired,
    missingPreferred: kw.missingPreferred,
    rationale,
    suggestions,
    keywords
  };
}
