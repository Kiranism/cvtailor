# Plan 040: Prove the exported PDF is ATS-parseable — rendered text-layer verification

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md`.
>
> **Drift check (run first)**:
> `git diff --stat c7810fc..HEAD -- scripts/generate-template-covers.mjs src/features/resume/templates src/features/resume/utils/ats-match.ts package.json`
> If any of these changed since this plan was written, compare the "Current
> state" facts against the live code before proceeding; on a mismatch, treat
> it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: M
- **Risk**: LOW (new standalone script only; no product code changes)
- **Depends on**: none
- **Category**: tests + direction
- **Planned at**: commit `c7810fc`, 2026-07-26

## Why this matters

The ATS score is computed from **form data**. The user ships a **PDF**. Nothing
today proves the PDF's text layer actually contains the words the score was
based on — if a template mangles the text layer, the app says "92, ATS-ready"
about a file an ATS parses as garbage. This failure class is real in this repo's
history: with custom fonts, `@react-pdf/renderer` produced corrupted extractable
text (ligature substitution), which is why all templates use the built-in
Helvetica faces today. This plan adds an automated check that renders every
registered template and asserts the text layer round-trips: every scoreable
fact (name, contact, titles, skills, bullet content, JD keywords) must be
extractable from the actual PDF bytes. Neither Resume Worded nor Jobscan can
offer this — they don't control rendering; this app does.

## Current state

- `scripts/generate-template-covers.mjs` — the exemplar pipeline. It esbuild-
  bundles each template component, renders it with a complete `PLACEHOLDER`
  resume via `@react-pdf/renderer` to PDF bytes **in Node**, then uses headless
  Chrome only to rasterize PNGs. The template list there (matching the
  registry) is:
  `template-nine`, `template-four`, `template-five`, `template-six`, `template-eight`.
  The `PLACEHOLDER` object in that script (personal details, jobs with
  markdown descriptions like `- Led development of a microservices platform serving **2M+ users**.`,
  educations, skills, tools, languages) exercises every field a template
  renders.
- `src/features/resume/utils/ats-match.ts` — exports `buildMatchIndex` and
  `indexHasTerm`; using the app's own matcher against the extracted text is the
  strongest possible assertion ("the score's matcher finds keyword X in the
  exported bytes").
- `pdfjs-dist` is available in `node_modules` (dependency of the `react-pdf`
  preview). Its legacy build (`pdfjs-dist/legacy/build/pdf.mjs`) runs in plain
  Node and exposes `getDocument(...).promise` → `page.getTextContent()` — no
  browser needed for text extraction, so this script needs **no Chrome**,
  unlike the covers script.
- Bullet descriptions are stored as a markdown subset (`- ` bullets, `**bold**`)
  — templates render the text without the markers, so sentinels must be
  compared with markers stripped.
- Verification-script convention in this repo: standalone script, no test
  framework, prints `ALL PASS (N assertions)` and exits 0/1 — see
  `scripts/verify-ats-score-v3.ts`.

## Commands you will need

| Purpose   | Command | Expected on success |
|-----------|---------|---------------------|
| Install   | `pnpm install` | exit 0 |
| Run check | `pnpm verify:pdf` | per-template PASS lines + `ALL PASS`, exit 0 |
| Typecheck | `pnpm typecheck` | exit 0 |
| Lint      | `pnpm lint` | exit 0, no new warnings |

## Scope

**In scope**:
- `scripts/verify-pdf-text-layer.mjs` (create)
- `package.json` (add one script: `"verify:pdf": "node scripts/verify-pdf-text-layer.mjs"`)
- `plans/README.md` (status row only)

**Out of scope** (do NOT touch):
- Any template component — if a template FAILS the check, that is a *finding*
  to report, not something to fix in this plan.
- `scripts/generate-template-covers.mjs` — copy patterns from it; don't refactor it.
- The ATS scoring service and matcher.

## Git workflow

- Branch off current HEAD: `advisor/040-pdf-text-layer`.
- Commit style: lowercase conventional prefix, imperative (match `git log`).
- **Do NOT add `Co-Authored-By` / `Claude-Session` trailers.**
- Do NOT push; leave the branch for the maintainer.

## Steps

### Step 1: Extract the shared fixture

In the new script, import or replicate the `PLACEHOLDER` resume from
`scripts/generate-template-covers.mjs` (replicating is fine — it is a plain
object literal; keep values identical so the two scripts stay comparable).
Derive from it a `SENTINELS` list of strings that MUST appear in the text
layer, at minimum:

- full name (`fname` + `lname`), email, phone
- `resume_job_title`
- every `jobTitle` and `employer`
- every education `school` and `degree`
- at least 5 skill/tool names
- for each job, one distinctive phrase per bullet with markdown stripped
  (e.g. `microservices platform serving 2M+ users`)

Plus a `KEYWORDS` list of ~8 `AnalyzedKeyword`-shaped terms present in the
fixture (e.g. React, TypeScript, Node.js, CI/CD, microservices) for the
matcher-level assertion.

### Step 2: Render + extract per template

Model the render half on the covers script (esbuild-bundle the template
component with the fixture, render via `@react-pdf/renderer`'s `renderToBuffer`
or equivalent used there). Then extract text in-process:

```js
const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
const doc = await pdfjs.getDocument({ data: new Uint8Array(pdfBytes) }).promise;
let text = '';
for (let p = 1; p <= doc.numPages; p++) {
  const content = await (await doc.getPage(p)).getTextContent();
  text += content.items.map((i) => i.str).join(' ') + '\n';
}
```

Normalize both sides before comparing: lowercase, collapse all whitespace runs
to single spaces (pdf text items split mid-line).

### Step 3: Assert

For each of the five templates:
1. Every `SENTINELS` entry appears in the normalized extracted text
   (substring match on normalized strings).
2. Every `KEYWORDS` term satisfies `indexHasTerm(term, buildMatchIndex(extractedText))`
   — the app's own matcher, imported from
   `src/features/resume/utils/ats-match.ts` (esbuild-bundle the script or
   import via the same bundling approach as the covers script; the module is
   dependency-free and client-safe).
3. Extracted text length is sane (> 500 chars) — guards against a template
   rendering an empty/garbled layer that trivially fails everything.

Report per template: `PASS template-five (NN assertions)` or list each failed
sentinel. Exit non-zero if any template fails.

### Step 4: Wire the npm script + index row

Add `"verify:pdf"` to `package.json` scripts. Update the plan 040 row in
`plans/README.md`.

**Verify**: `pnpm verify:pdf` → `ALL PASS`, exit 0; `pnpm typecheck` and
`pnpm lint` still exit 0.

## Test plan

The script IS the test. Additionally verify it can fail: temporarily add a
bogus sentinel (e.g. `zzz-not-in-resume`) locally, confirm the script exits 1
naming it, then remove it before committing.

## Done criteria

- [ ] `pnpm verify:pdf` exits 0 with all five templates passing (or, if a
      template genuinely fails, the failure is reported to the maintainer and
      the plan stops — see STOP conditions)
- [ ] Negative test demonstrated (bogus sentinel → exit 1) and removed
- [ ] `pnpm typecheck` / `pnpm lint` exit 0
- [ ] Only in-scope files modified
- [ ] `plans/README.md` status row updated

## STOP conditions

- A template legitimately fails sentinel extraction (missing/corrupted text
  layer): STOP and report which template and which sentinels — fixing the
  template is a separate plan; do not patch it here.
- `pdfjs-dist` legacy build cannot be imported in Node (version moved the
  path): STOP and report the installed version and available entry points.
- Rendering requires a browser after all (the covers script's Chrome half
  turns out to be load-bearing for PDF *generation*, not just rasterizing):
  STOP — the plan's premise is wrong and it needs re-scoping.

## Maintenance notes

- Once green, this check is the factual basis for the "ATS-friendly" claim in
  the README/FAQ. Run it whenever a template changes (the covers script's
  trigger is the same); folding both into a future CI workflow is the natural
  follow-up (see the DX/CI audit finding).
- Future follow-up worth considering: run the extraction against a *user's
  actual resume* at export time (server-side, on demand) and warn if their
  content fails to round-trip — turns this from a dev check into a user-facing
  guarantee.
