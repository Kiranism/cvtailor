# Plan 039: ATS score v3 — list-only discount, writing-quality dimension, JD-frequency emphasis

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md`.
>
> **Drift check (run first)**:
> `git diff --stat 3837fb1..HEAD -- src/server/services/ats-analysis.ts src/features/resume/utils/ats-match.ts src/features/resume/utils/bullet-critique.ts`
> If any of these files changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: M
- **Risk**: MED (user-visible score semantics change — scores will drop, intentionally)
- **Depends on**: none
- **Category**: bug (score calibration) + direction (competitor parity)
- **Planned at**: commit `3837fb1`, 2026-07-26

## Why this matters

The maintainer reports freshly generated resumes score suspiciously high, and
the cause is confirmed by reading the code: resume generation
(`src/server/services/ai-resume.ts`) auto-fills the skills (8–14) and tools
(5–10) lists with the job description's exact terminology, and the scorer gives
a keyword found **only in those lists** the same full credit as one demonstrated
in an experience bullet. On top of that, generated resumes automatically score
100 on the title dimension (the generator sets the resume title to the JD title)
and usually 100 on sections — so an untouched generated resume lands in the
high 80s without a single tailored bullet.

This plan recalibrates the score and closes the two most visible gaps against
Resume Worded and Jobscan:

1. **List-only discount** — a keyword matched only in the skills/tools lists
   earns half credit. Demonstrating it in a bullet restores full credit.
2. **Writing-quality dimension** — the deterministic bullet critique that
   already exists in this repo (weak starts, passive voice, clichés, filler,
   pronouns, bad length) becomes a sixth scored dimension. This is the core of
   Resume Worded's score; today it influences nothing.
3. **JD-frequency emphasis** — a term the JD repeats 3+ times is treated as
   required even if extracted as "preferred", and a matched emphasized term that
   appears only once in the resume produces a "reinforce this" suggestion.
   Keyword-frequency comparison is Jobscan's signature feature.

No model-call changes, no schema changes, no UI changes — the client renders
`breakdown` generically and types `AtsDimension.key` as `string`, so the sixth
dimension flows through existing UI untouched.

## Current state

Relevant files:

- `src/server/services/ats-analysis.ts` — the ONLY file to modify. Contains
  `scoreAtsMatch` (lines ~137–243), the five dimension builders (~286–391),
  `buildAtsBreakdown` (~395–432), and `analyzeResumeAts` (~438–621).
- `src/features/resume/utils/ats-match.ts` — client-safe matching core
  (`buildMatchIndex`, `indexHasTerm`, `termCount`, `tokenize`, types
  `NormalizedResume`/`AnalyzedKeyword`/`MatchIndex`). **Read-only** — the chat's
  verify-after-apply feature re-runs this exact matcher on the client, and
  client/server parity is load-bearing.
- `src/features/resume/utils/bullet-critique.ts` — deterministic writing
  critique. **Read-only** — you will import `critiqueResume` from it.
- `src/features/resume/utils/chat-types.ts` — client mirror types.
  `AtsDimension.key` is `string` (line ~39–45); no change needed.
- `src/features/resume/components/ats-report-dialog.tsx` and
  `src/features/resume/components/resume-chat.tsx` — render `breakdown` by
  mapping over the array; no change needed.

### Excerpt A — `scoreAtsMatch` matching loop (`ats-analysis.ts`, ~197–231)

```ts
  for (const kw of unique) {
    const exact = indexHasTerm(kw.term, fullIdx);
    const viaAlias =
      !exact && (kw.aliases ?? []).some((a) => indexHasTerm(a, fullIdx));
    const matched = exact || viaAlias;

    if (kw.importance === 'required') {
      reqTotal++;
      if (matched) reqMatched++;
      else missingRequired.push(kw.term);
    } else {
      prefTotal++;
      if (matched) prefMatched++;
      else missingPreferred.push(kw.term);
    }
    (matched ? matchedKeywords : missingKeywords).push(kw.term);
    if (viaAlias) aliasMatched.push(kw.term);
    if (!matched && kw.present === true) synonymCovered.push(kw.term);

    if (matched && narrativeIdx && listIdx) {
      const forms = [kw.term, ...(kw.aliases ?? [])];
      const inNarrative = forms.some((f) => indexHasTerm(f, narrativeIdx));
      const inLists = forms.some((f) => indexHasTerm(f, listIdx));
      if (!inNarrative && inLists) listOnly.push(kw.term);
    }
    if (exact) {
      const count = termCount(kw.term, fullIdx);
      if (count >= STUFFING_THRESHOLD) stuffed.push({ term: kw.term, count });
    }
  }

  const numerator = reqMatched + PREFERRED_WEIGHT * prefMatched;
  const denominator = reqTotal + PREFERRED_WEIGHT * prefTotal;
```

Constants above the function: `PREFERRED_WEIGHT = 0.4`, `STUFFING_THRESHOLD = 6`.
`reqMatched`/`prefMatched` are declared as `let ... = 0` counters.

### Excerpt B — dimension key union and weights (`ats-analysis.ts`)

```ts
export type AtsDimension = {
  key: 'keywords' | 'quantification' | 'title' | 'sections' | 'length';
  ...
};
```

Current weight literals (each appears in a `weight:` property):
- `keywords` → `0.6` (inside `buildAtsBreakdown`, in the `keywordsDim` object)
- `quantification` → `0.15` (in `quantificationDimension`)
- `title` → `0.1` (**two** return objects inside `titleDimension` — the
  "no target title" branch and the normal branch)
- `sections` → `0.1` (in `sectionsDimension`)
- `length` → `0.05` (in `lengthDimension`)

`buildAtsBreakdown` assembles `[keywordsDim, quant.dim, titleDimension(...),
sectionsDimension(...), lengthDimension(...)]` and computes
`overall = Math.round(breakdown.reduce((sum, d) => sum + d.score * d.weight, 0))`.

### Excerpt C — keyword resolution + suggestion assembly in `analyzeResumeAts`

```ts
  let keywords: AnalyzedKeyword[] = parseKeywordList(parsed.keywords);

  // Freshly-extracted keywords must literally appear in the JD (cached sets
  // were validated when first extracted).
  if (!cached && keywords.length > 0) {
    keywords = filterKeywordsToJd(
      keywords,
      `${input.jobTitle}\n${input.jobDescription}`
    );
  }
  ...
  const kw = scoreAtsMatch(
    keywords,
    plainText,
    narrativeText(input.resume),
    listText(input.resume)
  );
```

Suggestions are assembled as `[...hints, ...(llmSuggestions | fallback),
...diagnostics.slice(0, 4)]` where `hints` currently holds the alias-matched
and synonym-covered messages, and `diagnostics` holds list-only,
quantification, title, length, and stuffing messages. The function returns
`{ ..., keywords }` — the router persists this list as the keyword cache on
first analysis, so whatever list this function returns becomes the stable set.

### Excerpt D — `bullet-critique.ts` API (read-only, import target)

```ts
export type BulletIssueType =
  | 'weak-start' | 'passive' | 'cliche' | 'filler'
  | 'pronoun' | 'no-metric' | 'too-long' | 'too-short';

export interface WritingReport {
  flagged: BulletCritique[];   // only bullets WITH issues
  totalBullets: number;
  flaggedCount: number;
  repeatedStarts: string[];
  summaryIssues: BulletIssue[];
}

export function critiqueResume(r: NormalizedResume): WritingReport
```

Each `BulletCritique` has `issues: BulletIssue[]` where each issue has a
`type: BulletIssueType`. `critiqueResume` is pure and deterministic (no model
call) and is already imported server-side by `writing-critique.ts` — importing
it into `ats-analysis.ts` is safe (no import cycle: `bullet-critique.ts` only
imports a type from `ats-match.ts`).

### Excerpt E — `ats-match.ts` helpers (read-only)

```ts
export function buildMatchIndex(text: string): MatchIndex
export function indexHasTerm(term: string, index: MatchIndex): boolean
export function termCount(term: string, index: MatchIndex): number
```

`termCount` counts occurrences of the term's compact token join (e.g.
"Next.js" → `nextjs`) in the n-gram index. Caveat: it counts the exact term
only (not aliases) and has no whole-word regex path — acceptable for frequency
*counts*; keep using `indexHasTerm` for match/no-match decisions.

### Conventions

- Import style within `ats-analysis.ts`: named imports from
  `@/features/resume/utils/ats-match` — follow the same alias style for the
  `bullet-critique` import.
- Comment style: block comments explaining *why*, above the code (see the
  existing comments in `ats-analysis.ts`). Match it.
- The repo has **no test runner**. Verification uses a standalone assertion
  script bundled with esbuild (a pattern already used during development).
  `--loader:.md=text` is required because `ats-analysis.ts` imports
  `./resume-skills`, which imports `.md` files as strings (a webpack rule in
  `next.config.ts` that esbuild must mirror).

## Commands you will need

| Purpose   | Command | Expected on success |
|-----------|---------|---------------------|
| Install   | `pnpm install` | exit 0 |
| Typecheck | `pnpm typecheck` | exit 0, no errors |
| Lint      | `pnpm lint` | exit 0 (~35 pre-existing warnings are normal; no NEW warnings) |
| Build     | `pnpm build` | exit 0 |
| Verify script | `pnpm exec esbuild scripts/verify-ats-score-v3.ts --bundle --platform=node --format=cjs --loader:.md=text --outfile=node_modules/.cache/ats-v3-check.cjs && node node_modules/.cache/ats-v3-check.cjs` | prints `ALL PASS`, exit 0 |

## Scope

**In scope** (the only files you should modify/create):
- `src/server/services/ats-analysis.ts`
- `scripts/verify-ats-score-v3.ts` (create; create the `scripts/` directory if absent)
- `plans/README.md` (status row only, at the end)

**Out of scope** (do NOT touch, even though they look related):
- `src/features/resume/utils/ats-match.ts` — the client re-runs this matcher
  for verify-after-apply; any change breaks client/server agreement.
- `src/features/resume/utils/bullet-critique.ts` and
  `src/server/services/writing-critique.ts` — consumed as-is.
- `src/features/resume/utils/chat-types.ts` — client `AtsDimension.key` is
  already `string`; widening nothing.
- All UI components and routers — the new dimension and suggestions render
  through existing generic code paths.
- The `analyzeResumeAts` prompt text / model-call code — no prompt changes in
  this plan.

## Git workflow

- Branch off current HEAD: `advisor/039-ats-score-v3`.
- Commit style: lowercase conventional prefix, imperative, like the repo's
  `git log` (e.g. `feat: two-tier AI models — ...`). One commit per step or one
  combined `feat: ats score v3 — list-only discount, writing dimension, JD-frequency emphasis`.
- **Do NOT add a `Co-Authored-By` or `Claude-Session` trailer** — this repo
  deliberately omits them.
- Do NOT push, and do NOT merge into `main` — leave the branch for the
  maintainer.

## Steps

### Step 1: List-only partial credit in `scoreAtsMatch`

In `src/server/services/ats-analysis.ts`, add a constant next to
`PREFERRED_WEIGHT`:

```ts
// A keyword that appears ONLY in the skills/tools lists — never demonstrated
// in a summary/experience/project line — earns half credit. Real screeners
// (and Jobscan/Resume Worded) discount bare list mentions; this is the main
// fix for generated resumes scoring high on a stuffed skills list.
const LIST_ONLY_CREDIT = 0.5;
```

Rework the matching loop (Excerpt A) so matched keywords contribute
fractional credit instead of a flat `1`:

```ts
  for (const kw of unique) {
    const exact = indexHasTerm(kw.term, fullIdx);
    const viaAlias =
      !exact && (kw.aliases ?? []).some((a) => indexHasTerm(a, fullIdx));
    const matched = exact || viaAlias;

    // Placement: matched only in the flat lists → discounted credit. When the
    // caller didn't split narrative/lists (older call sites, tests), every
    // match earns full credit — identical to v2 behavior.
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
```

Notes:
- This REPLACES the old standalone `if (matched && narrativeIdx && listIdx)`
  block — do not leave two copies of the list-only computation.
- `reqMatched`/`prefMatched` become fractional; the final
  `Math.round((numerator / denominator) * 100)` already handles that.
- Do not change the function signature, the returned fields, or the
  `matchedKeywords`/`missingKeywords` semantics (a list-only keyword still
  counts as *matched* in those arrays — it just earns half credit).

**Verify**: `pnpm typecheck` → exit 0.

### Step 2: Writing-quality dimension + weight rebalance

Still in `ats-analysis.ts`:

1. Add the import (alias style, with the existing imports at the top):
   ```ts
   import { critiqueResume } from '@/features/resume/utils/bullet-critique';
   ```
2. Widen the dimension key union:
   ```ts
   key: 'keywords' | 'quantification' | 'title' | 'sections' | 'length' | 'writing';
   ```
3. Add a dimension builder next to `quantificationDimension`:
   ```ts
   // Writing quality: fraction of bullets free of style issues (weak starts,
   // passive voice, clichés, filler, pronouns, bad length). 'no-metric' is
   // deliberately excluded — the quantification dimension already scores it,
   // and double-counting would punish the same gap twice.
   function writingDimension(r: NormalizedResume): AtsDimension {
     const report = critiqueResume(r);
     const styleFlagged = report.flagged.filter((b) =>
       b.issues.some((i) => i.type !== 'no-metric')
     ).length;
     const total = report.totalBullets;
     const clean = total - styleFlagged;
     const score = total === 0 ? 0 : Math.round((clean / total) * 100);
     return {
       key: 'writing',
       label: 'Writing quality',
       score,
       weight: 0.12,
       detail: `${clean} of ${total} bullets are free of weak starts, passive voice, clichés, filler, and length issues.`
     };
   }
   ```
   (Summary style issues and `repeatedStarts` stay un-scored — they feed the
   chat's "Review writing" flow, not the ATS number.)
4. Rebalance the weights. New table — the sum MUST be exactly 1.00:

   | key | old | new |
   |---|---|---|
   | keywords | 0.60 | **0.55** |
   | quantification | 0.15 | **0.12** |
   | writing | — | **0.12** |
   | title | 0.10 | **0.08** (BOTH return objects in `titleDimension`) |
   | sections | 0.10 | **0.08** |
   | length | 0.05 | 0.05 |

5. In `buildAtsBreakdown`, insert the new dimension after quantification:
   ```ts
   const breakdown: AtsDimension[] = [
     keywordsDim,
     quant.dim,
     writingDimension(resume),
     titleDimension(jobTitle, resume),
     sectionsDimension(resume),
     lengthDimension(plainText)
   ];
   ```
6. In `analyzeResumeAts`'s diagnostics section (after the quantification
   diagnostic), add:
   ```ts
   const writingDim = breakdown.find((d) => d.key === 'writing')!;
   if (bulletCount > 0 && writingDim.score < 70) {
     diagnostics.push(
       `Tighten your bullet writing — ${writingDim.detail} Use "Review writing" in the chat for per-bullet rewrites.`
     );
   }
   ```
   (`bulletCount` is already in scope from the `buildAtsBreakdown` return.)

**Verify**: `pnpm typecheck` → exit 0.

### Step 3: JD-frequency emphasis

Still in `ats-analysis.ts`, add an exported pure helper (near
`filterKeywordsToJd`) plus a constant:

```ts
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
  const reinforce: { term: string; jdCount: number; resumeCount: number }[] = [];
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
```

Wire it into `analyzeResumeAts`, immediately after the keyword list is
resolved (after the `filterKeywordsToJd` block in Excerpt C) and BEFORE
`scoreAtsMatch` is called:

```ts
  const emphasis = applyKeywordEmphasis(
    keywords,
    `${input.jobTitle}\n${input.jobDescription}`,
    plainText
  );
  keywords = emphasis.keywords;
```

Then add a hint after the existing `synonymCovered` hint block:

```ts
  if (emphasis.reinforce.length > 0) {
    hints.push(
      `The JD emphasizes ${emphasis.reinforce
        .map((r) => `${r.term} (${r.jdCount}× in the JD)`)
        .join(', ')} — each appears only once in your resume; work it into one more bullet or the summary.`
    );
  }
```

Notes:
- The promoted list is what the function already returns as `keywords`, so the
  router's first-analysis cache seeding persists promoted importances. That is
  fine: promotion is idempotent (already-required stays required; the same JD
  produces the same counts).
- Do not apply emphasis inside `extractJdKeywords` — analysis-time application
  covers both fresh and previously-cached keyword sets with one code path.

**Verify**: `pnpm typecheck` → exit 0.

### Step 4: Verification script

Create `scripts/verify-ats-score-v3.ts` — a standalone assertion script, no
test framework. Structure:

```ts
import {
  scoreAtsMatch,
  buildAtsBreakdown,
  applyKeywordEmphasis
} from '../src/server/services/ats-analysis';
import type { NormalizedResume } from '../src/features/resume/utils/ats-match';

let passed = 0;
let failed = 0;
function assert(cond: boolean, name: string) {
  if (cond) passed++;
  else {
    failed++;
    console.error(`FAIL: ${name}`);
  }
}
// ... assertions ...
console.log(failed === 0 ? `ALL PASS (${passed} assertions)` : `${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
```

Use a small helper to build a `NormalizedResume` (all fields present; empty
arrays/strings where unused). Required assertions:

1. **v2 compat (no placement split)**: `scoreAtsMatch([{term:'react',importance:'required'}], 'built apps with react')`
   (no narrative/lists args) → `score === 100`.
2. **List-only discount**: one required keyword present only in the lists text —
   `scoreAtsMatch(kws, full, narrative, lists)` where `narrative` lacks the
   term and `lists` contains it → `score === 50` and `listOnly` includes the term.
3. **Narrative full credit**: same keyword present in the narrative → `score === 100`
   and `listOnly` is empty.
4. **Mixed**: 2 required keywords, one narrative-matched + one list-only →
   `score === 75` (`(1 + 0.5) / 2`).
5. **matchedKeywords semantics preserved**: in case 2 the term is still in
   `matchedKeywords`, not `missingKeywords`.
6. **Breakdown shape**: `buildAtsBreakdown(resume, 'Frontend Engineer', text, 80, 8, 10)`
   → 6 dimensions, keys exactly
   `['keywords','quantification','writing','title','sections','length']` in
   that order, and weights sum to `1.0` within `1e-9`.
7. **Writing clean**: a resume whose only bullet is
   `'Led migration of 10 services, cutting deploy time 40%'` → writing
   dimension score `100`.
8. **Writing flagged**: add a second bullet `'Responsible for testing'`
   (weak start) → writing score `50`.
9. **no-metric excluded**: a resume whose only bullet is
   `'Shipped the new onboarding flow to production users'` (no digit, but no
   style issue) → writing score `100` (quantification, not writing, punishes it).
10. **No bullets**: writing score `0`.
11. **Promotion**: `applyKeywordEmphasis([{term:'kubernetes',importance:'preferred'}], jdText, resumeText)`
    where `jdText` contains "kubernetes" 3 times → returned keyword importance
    `'required'`; with 2 occurrences → stays `'preferred'`.
12. **Reinforce**: keyword with jdCount ≥ 3 and exactly one resume occurrence →
    appears in `reinforce` with correct counts; with two resume occurrences →
    not in `reinforce`; missing from resume entirely → not in `reinforce`.
13. **Idempotence**: running `applyKeywordEmphasis` twice produces the same
    keyword list (deep-equal by term+importance).
14. **Calibration sanity (the "sus score" fix)**: same keyword set scored with
    all terms list-only vs all terms in narrative → the list-only score is
    strictly lower.

**Verify**:
`pnpm exec esbuild scripts/verify-ats-score-v3.ts --bundle --platform=node --format=cjs --loader:.md=text --outfile=node_modules/.cache/ats-v3-check.cjs && node node_modules/.cache/ats-v3-check.cjs`
→ prints `ALL PASS (…)`, exit 0.

### Step 5: Full gates

**Verify** (all must pass):
- `pnpm typecheck` → exit 0
- `pnpm lint` → exit 0, no NEW warnings versus `main` (~35 pre-existing)
- `pnpm build` → exit 0

### Step 6: Update the plans index

In `plans/README.md`, find the "ATS score v3" section at the end and set plan
039's status to `DONE (<short SHA>)` with a one-line note (gates passed, N
assertions).

## Test plan

Covered by Step 4's standalone script (the repo has no test runner — do not add
one in this plan; a Vitest baseline is a separate planned effort). The script
must run the 14 assertion groups listed above and exit 0.

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `pnpm typecheck` exits 0
- [ ] `pnpm lint` exits 0 with no new warnings
- [ ] `pnpm build` exits 0
- [ ] Verification script prints `ALL PASS` and exits 0
- [ ] `grep -n "LIST_ONLY_CREDIT\|writingDimension\|applyKeywordEmphasis" src/server/services/ats-analysis.ts` shows all three present
- [ ] `grep -c "weight: 0" src/server/services/ats-analysis.ts` — weights are 0.55 / 0.12 / 0.12 / 0.08 (×2 in titleDimension) / 0.08 / 0.05 and sum to 1.00
- [ ] `git status` shows no modified files outside the in-scope list
- [ ] `plans/README.md` status row updated

## STOP conditions

Stop and report back (do not improvise) if:

- The drift check shows changes to any of the three listed files, or the code
  at the "Current state" locations doesn't match the excerpts.
- Making the change appears to require modifying
  `src/features/resume/utils/ats-match.ts` (it must not — if a helper seems
  missing there, re-read Excerpt E; everything needed is already exported).
- The new weights cannot be made to sum to exactly 1.00.
- A verification command fails twice after a reasonable fix attempt.
- `pnpm build` fails with an error mentioning `.md` modules or `resume-skills`
  (that indicates a bundling regression the plan did not anticipate).

## Maintenance notes

- **Scores will drop after this lands — that is the point.** A generated,
  untouched resume previously scoring high-80s should land meaningfully lower
  until keywords are demonstrated in bullets and the writing passes the style
  checks. The chat's score delta (`atsPrevScore`) will show a one-time drop on
  the first re-analysis after deploy; that is expected, not a regression.
- The keyword cache may persist promoted importances after the first post-v3
  analysis. Harmless and stable (promotion is idempotent), but if a future plan
  adds cache versioning, bump it here too.
- Deliberately deferred (candidates for future plans): hard/soft keyword
  categorization and years-of-experience/education requirement checks (both
  extend the extraction prompt); splitting the UX into separate "Match" and
  "Quality" scores (product call); feeding extracted keywords into the
  creation-time generation prompt (separate plan candidate — raises the
  *starting* score legitimately).
- A reviewer should scrutinize: the removal of the old standalone list-only
  block (no double-push into `listOnly`), the two `titleDimension` weight
  literals both being 0.08, and that `applyKeywordEmphasis` runs BEFORE
  `scoreAtsMatch` in `analyzeResumeAts`.
