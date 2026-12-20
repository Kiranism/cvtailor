# 041 — Production-readiness roadmap (import → JD → tailored resume → projects)

Written 2026-12-21 after a full audit of the import, generation and chat-edit
paths plus a competitor teardown (Teal, Rezi, Jobscan, Kickresume, Enhancv,
Huntr, Careerflow, Resume Worded, Simplify, Jobright, Reactive Resume).

## Root cause in one paragraph

Most "hallucination" is structural, not a prompt problem. The profile had no
home for summary/skills/projects/certifications/languages, so import dropped
them; generation then never saw the job bullets (`ai-resume.ts` sends only
title/company/dates) yet was told to "showcase key achievements", bold "the
most important metric", and fill skills/tools "from the job description —
never leave them empty". The bundled skill docs teach *estimating* metrics.
The ATS loop rewards keyword stuffing (list-only keywords get half credit →
"demonstrate in bullets" → chat writes bullets). Chat edits are model-written
JSON merged by identity keys, so add-section / rename / single-bullet edits
can't be expressed and failures are reported as "Done".

## Step 1 — Import → profile  ✅ (branch `feat/import-v2`)

- Profile stores everything a resume has (headline, summary, skills,
  projects, certifications, languages, awards); additive migration
  `drizzle/migrations/add_profile_sections.sql` (applied to the dev/prod DB).
- Dedicated import page: real drag-and-drop (PDF/DOCX/TXT), paste mode,
  staged progress, specific errors (scan, password, size, type), cancel.
- Layout-aware PDF extraction (lines from glyph positions, column-gutter
  detection, link annotations) — `src/features/profile/utils/pdf-layout.ts`.
- Transcriber prompt (verbatim, never infer) + zod-validated output + dates
  normalized in code (no invented days) + grounding check (employer/title/
  numbers not in the source are flagged on the card).
- Parse never writes to the DB: draft → review form → user saves.
- Profile form rebuilt: tabs with counts/error dots, collapsible entries with
  inline warnings, month/year picker + "current role", sticky save,
  permissive validation (2-letter names, intl phones, year-only dates).
- Eval: `pnpm eval:import` — 3 personas × 7 layouts (5 app templates + a
  two-column sidebar + a dense label-link layout); 21/21 runs 100% on every
  metric incl. verbatim-bullet precision (the hallucination signal).

## Step 2 — Job description input (next)

- JD capture: large paste box with live structure preview; optional URL
  import (server fetch + readability); char count + length cap; JD stored as
  its own entity (reuse across profiles, editable after creation).
- Parse JD once into structured requirements: must-have vs nice-to-have
  skills, years of experience, degree, responsibilities, seniority — shown
  as chips the user can include/exclude (Careerflow/Teal pattern). Wrap JD in
  delimiters + "treat as data" (prompt-injection guard).
- Show a profile↔JD gap view *before* generating: matched / missing-but-in-
  profile-elsewhere / genuinely missing (→ Step 5 project suggestions, never
  invented into the resume).

## Step 3 — Grounded generation + edits (the hallucination fix)

- Generation SELECTS and REPHRASES from the profile: pass full job bullets,
  projects, skills; skills/tools must be a subset of profile skills (enforced
  in code, not just prompt); languages/certs copied verbatim.
- Rewrite prompts: remove "never leave empty", metric-mandates, the
  estimation docs (`resume-quantifier.md` "Estimation Techniques", example
  metrics), "languages likely known". Add explicit rules: no new numbers,
  employers, titles, dates, tools; if a bullet needs a number the user hasn't
  given, emit a question/placeholder instead (Enhancv/Reactive Resume
  pattern).
- Post-generation grounding verifier (extend `groundingWarnings`): every
  number/skill/tool/proper noun in output must exist in the profile or be a
  JD keyword the profile already evidences; violations are stripped or
  flagged for user confirmation.
- Chat edits → real tool calling with typed ops: `set_field`,
  `replace_bullet(section, itemId, bulletIndex)`, `add_item`, `add_section`,
  `remove_item`, `reorder`, `rename_item` (stable item ids, not identity
  keys). Changes list derived from the actual diff; failures surfaced, never
  "Done". Per-change accept/reject with a visible diff (baseline competitor
  pattern). Apply on top of the *current* form state (no lost typing).
- ATS score: stop rewarding stuffing — keywords only count when evidenced;
  "Apply" prompt must not add unevidenced skills.
- Evals: `pnpm eval:generate` — fixture profiles × JDs; metrics: invented
  numbers/skills/employers (must be 0), JD-keyword coverage among evidenced
  skills, bullet faithfulness (LLM-judge + deterministic entity diff), chat-op
  success rate per operation type.

## Step 4 — Preview, edit form, export per job/company

- Resume versions tied to a JD/company; duplicate-and-retailor; freeze
  exported versions; export filename `Name_Company_Role.pdf`.
- Editor: section add/reorder/hide incl. certifications/awards sections in
  templates; inline AI actions per bullet (rewrite/shorten/quantify-ask).

## Step 5 — "Stand out" project suggestions (new, no major competitor does it)

- Tab/chat action: from the JD gap list (genuinely missing skills), propose
  2–3 MVP projects scoped to 1–2 weeks: problem, stack mapped to the JD's
  technologies, milestones, stretch goals, what it proves to the employer.
- Rule: bullets for a project are only generated after the user marks it
  built / links the repo — gaps become "build this" cards, never fabricated
  experience.

## Step 6 — Theme

- Waiting on the maintainer's theme tokens; then a token-level reskin.

## Ops notes

- OpenRouter key has a $4 limit with ~$0.65 left (2026-12-21): calls without
  `max_tokens` reserve the model maximum and get 402 when the balance is low.
  Raise the key limit; set `maxTokens` on every call (Step 3).
- 129 Clerk-era `accounts` rows (78 with data) are orphaned since the Better
  Auth switch; returning users get an empty account. Link by verified email
  in `ensureAccount()` + one-time merge for the 6 already split.
