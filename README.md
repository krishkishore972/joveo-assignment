# Talent Market Scout

A TypeScript-only hiring-market research agent for the Joveo technical assessment.
The goal is to turn a role and location into an evidence-backed brief using real
job postings: employer demand, advertised pay, requested skills, and hiring
recommendations.

## Current status

The Turborepo scaffold is initialized. It contains a Next.js starter application
and shared UI, linting, and TypeScript configuration packages.

The Express API implements clarification/resume, budgeted Adzuna search, evidence
analysis, and validated JSON/Markdown briefs. The Next.js web app in `apps/web`
drives that API: a request form, a clarification round, long-run progress, the full
brief, and JSON/Markdown downloads. Two real sample runs are committed under
`samples/`, and the design is described in
[`docs/write-up.md`](docs/write-up.md).

Remaining before submission: a short walkthrough and repository publication.

## Repository structure

```text
.
├── apps/
│   ├── api/                      # Express API, LangGraph workflow, and tests
│   └── web/                      # Next.js application (workspace: web)
│       ├── app/                  # App Router pages, components, and styles
│       ├── lib/                  # API client, shared types, and formatters
│       ├── public/               # Static assets
│       ├── next.config.js
│       └── package.json
├── packages/
│   ├── ui/                       # Shared React components (@repo/ui)
│   │   └── src/                  # Button, card, and code components
│   ├── eslint-config/            # Shared ESLint rules (@repo/eslint-config)
│   └── typescript-config/        # Base, Next.js, and React library TS configs
├── AGENTS.md                     # Repository instructions for coding agents
├── docs/write-up.md              # One-page design note and graph description
├── samples/                      # Two real runs with briefs and run notes
├── package.json                  # Root scripts and tool versions
├── pnpm-lock.yaml                # Dependency lockfile
├── pnpm-workspace.yaml           # Registers apps/* and packages/*
├── turbo.json                    # Task dependencies and caching configuration
└── README.md
```

## Technology

### Installed

- Node.js **24 or newer**
- pnpm **11.25.0**, as pinned in `package.json`
- Turborepo **2.11.x**
- Next.js **16**, React **19**, and TypeScript **7**
- ESLint and Prettier

### Planned agent dependencies

- **LangGraph JS:** typed state, conditional routing, checkpointing, and human
  pause/resume.
- **LangChain JS:** LLM integration and a model-bound jobs-search tool.
- **Zod:** runtime validation and structured output schemas.
- **Public jobs API:** Adzuna is the initial candidate; verify credentials and
  location coverage before integration.
- **Vitest:** repeatable unit and workflow tests.

The implementation will use TypeScript equivalents of the assessment's Python
examples: LangChain's `tool()` instead of `@tool`, and Zod schemas instead of
Pydantic. These choices should be explained in the final write-up.

## Getting started

Run commands from the repository root.

1. Install Node.js 24+ and pnpm 11.25.0.
2. Install dependencies:

   ```sh
   pnpm install
   ```

3. Start development:

   ```sh
   pnpm dev
   ```

4. Open [http://localhost:3000](http://localhost:3000).

The web app and the API run separately. Copy `apps/api/.env.example` to
`apps/api/.env` and provide Groq and Adzuna credentials; copy
`apps/web/.env.example` to `apps/web/.env.local` if the API is not on
`http://localhost:4000`. `NEXT_PUBLIC_API_URL` is embedded in the browser bundle,
so it must never hold a secret.

The web app calls the API directly from the browser, so the API sets CORS headers
for the origins in `WEB_ORIGIN` (comma-separated, default
`http://localhost:3000`). Set it to the deployed web origin before running the API
on EC2. The API's `PORT`, credentials, and `WEB_ORIGIN` are server-only; only
`NEXT_PUBLIC_API_URL` belongs in the web build.

`POST /requests` assesses clarity and pauses for clarification if necessary.
`POST /requests/:threadId/resume` continues a paused thread with `{ "answer": "..." }`.
A clear request plans and searches Adzuna, fetching additional pages if needed.
It returns `searchPlan`, the latest `searchResponse`, `searchDecision`,
`evidenceCounts` (retrieved/relevant/excluded), `brief` (the validated JSON object),
and `markdown` (rendered from that same brief). Status is `search_completed`
when the relevant-posting target is met, or `limited_evidence` when the approved
budget, available variants, or broadening limit is exhausted. Both are normal
HTTP 201 outcomes for a new run (HTTP 200 on resume), with a completed brief.
`limited_evidence` briefs explicitly report sparse or empty evidence and collection
limits; they are not failed searches. During clarification, after the clarification
limit, or on a jobs API failure, `brief` and `markdown` are both null.
The validated brief is checkpointed; Markdown is derived when responding.
If generation fails, HTTP 500 returns only `INTERNAL_ERROR` and the thread ID;
computed evidence remains checkpointed, but no partial brief is published.
**Submitting a clear request (or clarifying one) can consume up to four live
Adzuna calls, including failures.**
Starting the server or checking `/health` does not.

After filtering, graph state records the executed search, its attempt count, and
a sufficiency decision. Pagination reuses the same query and filters, merges
unique posting IDs in state, and stops at the target or configured budget
(1–4 calls, default 4). The API's server-side budget is checkpointed on intake
and preserved across clarification; it cannot be raised through request JSON.
`searchResponse` is the latest successful raw page; graph `postings` and
`relevantPostings` hold the cumulative evidence. When a query is exhausted,
the graph tries an unused approved title variant at page 1, at most twice.
Case-only duplicate variants are skipped. Country, location, date window, and
page size stay unchanged; pagination and broadening share the same call budget.
A failed Adzuna attempt is counted and checkpointed; earlier evidence is retained;
the API returns HTTP 502 with `status: "search_failed"` and a sanitized
`searchError` (code and optional upstream status, represented as null if absent).
Failures stop the run without automatic retry.

### Available commands

| Command                   | Purpose                                                          |
| ------------------------- | ---------------------------------------------------------------- |
| `pnpm dev`                | Start workspace development tasks                                |
| `pnpm build`              | Build apps and packages with configured build scripts            |
| `pnpm lint`               | Run workspace lint checks                                        |
| `pnpm check-types`        | Generate Next.js types and run workspace TypeScript checks       |
| `pnpm format`             | Format TypeScript, TSX, and Markdown files across the repository |
| `pnpm --filter web dev`   | Start only the web application on port 3000                      |
| `pnpm --filter web build` | Build only the web application                                   |
| `pnpm --filter web start` | Serve the built web application; build it first                  |

API verification: `pnpm --filter api test` and `pnpm --filter api check-types`.
Tests use simulated provider responses, not live jobs API calls.

For an explicitly approved live check, run from `apps/api`:

```sh
pnpm exec tsx --env-file=.env src/scripts/verify-search.ts --live
```

This permits at most one Adzuna attempt, reports the HTTP/search outcome before
saving, and writes a redacted fixture under git-ignored `.local/adzuna/`.
Known credential values (including application-ID attribution in source URLs)
are replaced with `[REDACTED]` in saved strings. Use those redacted links for
offline testing only. Without `--live`, the script exits without network access.
The verifier defaults to one call. With explicit approval, append
`--max-calls=2` (accepted range 1–4) to permit a pagination test. This budget is
passed into the graph so it ends normally before another request; the transport
guard remains as a defensive fallback. `limited_evidence` is accepted as a
successful bounded run. Evidence is saved even on errors. Do not raise the
budget without approval.

Earlier live result: the next-page node and merge were verified across two real
pages (100 unique postings). The full graph returned HTTP 500 after page 1,
before requesting page 2. Replaying relevance classification against the saved
postings reproduced a Groq TPM 429 (8,000 tokens/minute). The installed LangChain
retry classifier treats the billing link in Groq's temporary-limit message as
exhausted quota, so the configured retries do not recover this error.
The original exception was not saved, so its exact identity remains unconfirmed.

Unexpected graph errors now return a thread ID with `INTERNAL_ERROR`, not
provider details. The verifier retains that checkpoint's pending nodes and
redacted private diagnostics.

Model invocations now retry recognized temporary Groq TPM 429s at most twice,
using `Retry-After` or the provider's message hint (at most 60 seconds per wait).
Requests larger than the TPM limit, daily/quota/auth failures, and unknown errors
are not retried. SDK/LangChain automatic retries are disabled so attempts cannot
multiply. Only the failed model invocation is repeated, never a jobs fetch.
Relevance filtering sends only posting IDs without an existing decision in the
same run; earlier relevant/excluded decisions are preserved across pages.
These fixes are verified with simulated responses; a new live recovery check
has now fetched both pages and correctly merged 100 unique postings. The run
stopped at `filterPostings` because the model's batch decisions did not cover
every posting ID exactly once. Earlier decisions were preserved; strict
coverage validation was not bypassed. No terminal TPM failure was reported,
but retry occurrence was not logged. Full-flow completion remains unverified.

Relevance output now uses `includeRaw: true` to retain rejected content alongside
parsed output. Missing/duplicate/unknown IDs and malformed schemas trigger at
most two corrective calls for that batch, with explicit expected IDs and
validation feedback. Earlier batches/pages are not reclassified. Persistent
failure throws `RelevanceOutputError` with per-attempt diagnostics, which the
verifier redacts before saving. Temporary TPM retries remain separately bounded:
at most three transport attempts per logical model call, hence at most nine
transport attempts for a batch needing all output-correction attempts.

A subsequent Groq-only replay of the saved checkpoint completed its 50 pending
postings: all 100 IDs had exactly one decision (19 relevant, 81 excluded), with
earlier decisions unchanged and no Adzuna calls. No correction was needed during
that replay; malformed-output recovery is verified with simulated responses.
The original rejected response was not retained, so its exact mismatch subtype
remains unknown. This replay is not a fresh full-graph search verification.

Latest fresh full-graph test fetched two real pages and classified all 100 unique
postings exactly once (21 relevant, 79 excluded), without an uncaught model error.
It then requested page 3 to approach the relevant-posting target; the approved
two-call verifier cap blocked that request, resulting in 502/search_failed.
This verifies integrated processing through page 2, not normal four-call
termination. The blocked request consumed no Adzuna call; the graph's client
invocation counter includes it, whereas the verifier's actual HTTP counter does not.
That live run predates graph-aware budget exhaustion. The current budget and
broadening behavior is verified offline, including clear and interrupt/resume
HTTP flows over saved real Adzuna pages with simulated model responses. Both
flows terminated with 100 unique postings; budget-limited, empty, sparse,
overlapping, and broadened-query failure cases are also covered. No fresh live
provider calls were made for this implementation.

## Planned workflow

```text
Hiring request
  → Check whether role and location are clear
      → If ambiguous: ask 1–3 questions, interrupt, and resume on the same thread
  → Create a search plan
  → Let the model call the jobs API tool
  → Filter irrelevant postings and remove duplicates
  → Check whether enough relevant postings were found
      → If not: fetch another page or try an unused title variant, at most twice
      → Stop at the approved total call budget with limited evidence
  → Analyse postings in batches
  → Merge evidence and calculate statistics
  → Generate a validated brief
  → Export JSON and Markdown
```

The full flow through brief generation is graph-wired. Start/resume HTTP responses
include the validated brief as JSON and its Markdown rendering. A complete live
Data Analyst/Bangalore run returned HTTP 201 limited_evidence using one Adzuna
call: 50 retrieved, 14 relevant, no graph errors. Saved JSON/Markdown agreement
and schema validation passed. Salary remained null because unit context was
unverified. Relevance consistency and extraction completeness still need review;
this is an end-to-end mechanics pass, not a semantic quality sign-off.

The validated brief contract is now defined in
`apps/api/src/agent/brief-schema.ts`. It requires two–three summary sentence
entries, insights covering demand/pay/skills, recommendations, exactly one
allowed hiring outlook with a one-line reason, run notes, computed statistics,
and source references. Missing pay supports a null salary recommendation.
Insight counts must match distinct known posting IDs. Confidence ceilings are
High at 50+ supporting postings, Medium at 10–49, otherwise Low; quality concerns
may always lower confidence. These are project heuristics, not statistical
confidence intervals or estimates of whole-market coverage.
Recommended skills must exist in the extracted evidence. A salary band must be
the middle 50% of at least five postings in one comparable currency/period group.
Counts, target outcome, and search budgets must agree across the brief.
Public source links must use HTTP(S) without embedded user credentials.
This validates structure, arithmetic references, and evidence IDs—not the
semantic truth of arbitrary prose.

`nodes/generate-brief.ts` uses `withStructuredOutput(..., { method: "jsonSchema" })`
for two–three qualitative summary sentences, with at most two corrective calls.
Numerical prose outside the exact scope labels is rejected. `build-brief.ts`
supplies computed insights, confidence tags, recommendations, sources, and run notes.
An empty sample produces an explicit insufficient-evidence brief without an LLM call.
`render-brief.ts` validates the assembled object and renders both JSON and Markdown;
dynamic Markdown text is escaped and source URLs are validated.
This is not a semantic fact-checker for the model's summary.

Outlook is an explicit advertising-demand heuristic, not a candidate-supply estimate:
below 20 postings defaults to Competitive with an insufficient-evidence caveat;
100+ postings, 20+ employers, and at least half posted in the last seven days
implies Hard to fill; otherwise 1–3 known employers implies Favourable;
remaining cases are Competitive. Skill confidence is capped at Medium for snippet
coverage. A recommended salary band additionally requires all observations in the
chosen group to have both bounds; no currency or pay-period conversion is performed.

Skill extraction runs once after a normal search stop (target met or limited
evidence), not between pages or after a failed jobs request. It processes five
relevant postings per call, extracting up to eight explicitly
named skills per posting with source-excerpt IDs. TypeScript resolves selected
IDs into unchanged supporting quotes; the model no longer writes quotation text.
Only the first 1000
description characters are supplied; truncation IDs are returned. These limits
can undercount skills and are disclosed in the report. Platforms explicitly used
in duties count as skills, not only names in requirements lists. Extraction
prioritizes named tools/languages/platforms before broader methods and domain skills;
company marketing is not skill evidence. Case and
whitespace duplicates are removed per posting. An `aggregateSkills` node then
merges explicitly supported aliases (e.g. PowerBI/Microsoft Power BI and
SQL/Structured Query Language) and counts each canonical skill once per posting.
Distinct technologies such as SQL, PostgreSQL, and MySQL remain separate.
Unknown names are normalized for case and whitespace only.

`skillFrequencies` records the canonical name, unique posting count, supporting
posting IDs, and a percentage rounded to two decimals. Its denominator is all
unique relevant postings, including those with no visible skills. Rows sort by
count descending, then name; no skill evidence produces an empty list, not a
fabricated statistic. These are observed mention rates in retrieved snippets,
not whole-market prevalence. Original extracted names and quotes stay intact.

`postingSkills`, `skillFrequencies`, `skillInputTruncatedIds`, and `marketStats`
are checkpointed in graph state. The brief exposes aggregated skills and
statistics; posting-level extraction diagnostics remain internal.
Empty relevant results make no extraction-model calls. Persistent extraction
errors retain the search checkpoint and redacted raw output diagnostics in the
verifier. One complete live run was reviewed; missed terms prompted an instruction
refinement and a Groq-only replay. The relevance rubric also now
distinguishes domain specializations, adjacent titles with insufficient evidence,
and title/body conflicts. See `tasks/backend-quality.md` for reviewed replay cases.

The approved follow-up replay did not complete: two reviewed relevance cases
still failed, and skill extraction rejected altered quotation punctuation after
bounded correction. The subsequent offline fix requires relevance evidence
(`basis` plus a literal quote), restricts title-only inclusion to the primary
role with seniority/level variations, and supplies posting/skill-specific
correction feedback. Adjacent titles need description evidence. Literal quote
validation does not establish semantic relevance or extraction completeness.
A second replay stopped in relevance filtering when whole-batch corrections
introduced new quote errors. Correction requests now resend only unresolved
postings, preserving validated records and original ordering under the same
two-correction limit. Unknown IDs cannot overwrite accepted results. This latest
recovery change passed offline checks and a further replay confirmed correction
requests shrink to the failed ID. That replay still stopped because the model
stitched a quote with ellipses. Exact quote validation remains enforced; complete
post-fix model quality and final brief generation have not yet passed.

The latest offline change replaces quotation generation in both relevance and
skill responses with posting-scoped `evidenceId` selection. Relevance IDs reference
the title or description excerpts (up to 1000 characters each). Skills can select
only description excerpts, capped at 160 characters with 80-character overlap
to retain names across chunk boundaries. Stored skill evidence remains a string
retrieved directly from the selected excerpt. Unknown IDs, cross-posting IDs,
title-only support for adjacent roles, and unsupported skill names are rejected.
Targeted corrections and the two-correction limit remain unchanged.
Excerpt selection establishes source provenance, not semantic relevance or
completeness. A Groq-only replay then completed the full saved-data pipeline:
11 included/39 excluded, all six reviewed labels matched, Salesforce recovered
as a skill, and a validated brief was generated. That required two fixes: recovery
now waits for the longer of Groq's header and body retry hints, and corrective
feedback quotes the rejected excerpt text when a skill name falls outside the
selected window. The run used eight Groq attempts and zero Adzuna calls; evidence
and the brief are under `.local/verification/`.

### Deterministic market statistics

`aggregateSkills → marketStatistics → generateBrief → END` checkpoints `marketStats`, initially
null, after normal search/skill completion (including limited-evidence runs).
It uses relevant postings only; empty results produce an explicit zero-sample
summary. Clarification and failed search/extraction paths leave it unset.
The deterministic `summarizeMarket()` helper ranks
the top ten employers (case/whitespace normalization only), records unknown
employers, and counts rolling 7/30-day posting recency against an explicit UTC
observation time. The seven-day count is a subset of the thirty-day count.
Invalid/future dates are counted separately; date-only values use midnight UTC.

Salary disclosure counts require positive, valid, non-predicted bounds.
Comparable statistics additionally require explicit currency and pay period.
Each currency/annual-monthly-hourly combination stays separate: no FX conversion,
hourly annualization, or inferred working hours. Ranges use their midpoint;
a single boundary uses that boundary and is counted separately. Median and
quartiles use linear interpolation at `(n - 1) × p`. These are sample statistics,
especially uncertain for small or single-bound groups.

Normalized Adzuna postings currently set `salaryCurrency` and `salaryPeriod` to
null because this integration has not verified their unit context. Such records
can count toward disclosure but never produce a guessed salary median. Predicted,
unknown-source, invalid, missing, and unknown-context pay records have explicit
exclusion counts. A saved 21-relevant-posting snapshot yielded 19 employers,
17 postings within seven days, and two non-predicted salaries; neither had
verified unit context, so no comparable pay group was produced.

Keep model calls and API credentials server-side. Preserve the thread identifier
across clarification requests so a paused graph resumes correctly.

Use TypeScript code for counts, percentages, and salary statistics. Use the LLM
for clarification, search decisions, skill extraction, and evidence-grounded
writing.

### Expected report

- **Summary:** 2–3 sentences describing the role and location.
- **Demand:** relevant posting counts, recency, and top hiring employers.
- **Compensation:** median, middle 50% range, and salary disclosure rate, using a
  consistent currency and pay period.
- **Skills:** normalized skill names, counted once per posting.
- **Insights:** confidence tags and supporting posting counts.
- **Recommendations:** suggested title, salary band, and skills to emphasize.
- **Hiring outlook:** Favourable, Competitive, or Hard to fill, with a reason.
- **Run notes:** clarification questions and answers, assumptions, evidence, and
  limitations.

Posting counts describe the retrieved sample, not necessarily the entire market.
Job ads also do not directly measure candidate supply. Missing evidence must be
disclosed rather than replaced with invented numbers.

## Sample runs

Two real runs are committed under `samples/`, both produced through the HTTP API
with a one-call Adzuna budget:

| Sample               | Input                       | Outcome                                                                                                                                                                                                 |
| -------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `samples/clear/`     | `Data Analyst`, `Bangalore` | HTTP 201 `limited_evidence`; 50 retrieved, 13 relevant/37 excluded; brief valid; 22 Groq HTTP attempts including TPM waits                                                                              |
| `samples/ambiguous/` | `Engineer`, `Texas`         | Asked two questions (discipline, city vs statewide); resumed with `Software Engineer ... statewide Texas`; HTTP 201 `limited_evidence`; 50 retrieved, 24 relevant/26 excluded; brief valid; 37 attempts |

Each folder holds the request, API response, validated brief (`brief.json`), rendered
report (`brief.md`), redacted graph state (`state.json`), and `run-notes.md`; the
ambiguous sample also stores the questions and answer. The state file keeps the
postings, relevance reasons, skill evidence, and market statistics, so every number
in the brief is traceable. Source links keep the advert ID and drop Adzuna's
`utm_source` application ID; credentials are absent from every file.

Salary is unsupported in both briefs because no posting exposes a verified currency
and pay period. Skill confidence is capped at Low/Medium for these sample sizes.

## Implementation checklist

- [x] Initialize the TypeScript Turborepo and Next.js app.
- [x] Define typed graph state and Zod schemas.
- [x] Implement clarification with `interrupt()` and `Command` resume.
- [x] Add checkpointing and stable thread IDs.
- [x] Implement conditional clarification and search-retry routing.
- [x] Bind a real jobs-search tool to the model.
- [x] Add relevance filtering, deduplication, and bounded search broadening.
- [x] Add batched analysis, including support for more than 200 postings.
- [x] Normalize salaries and skill aliases; calculate traceable statistics.
- [x] Generate validated JSON and readable Markdown briefs.
- [x] Handle vague answers, sparse results, missing salaries, and API failures.
- [x] Add tests (333) and the HTTP API for clarification, runs, and downloads.
- [x] Add `.env.example` files (API and web) without secrets.
- [x] Save two real sample runs in `samples/`: clear and ambiguous requests.
- [x] Add the one-page architecture and limitations write-up (`docs/write-up.md`).
- [x] Add the web UI: request form, clarification, progress, brief, and downloads.
- [ ] Record the 2–3 minute walkthrough.

## Secrets and submission safety

- Never commit API keys or credentials. Use ignored local environment files.
- Add documented environment variable names when providers are selected.
- Keep credentials out of browser code, logs, and exported samples.
- Published source links drop Adzuna's `utm_source` application ID during
  normalization, so exported briefs cannot leak it.
- **The confidential assessment PDF is currently tracked in git history.** It must
  be removed from history (not only the working tree) before the repository is
  published. It remains in the working directory only as local reference.
- The final submission needs a public repository, setup instructions, two sample
  runs with JSON and Markdown output, a one-page write-up, and a demo walkthrough.

## Known limitations

- Job descriptions are Adzuna snippets, not full adverts. Skills come from the first
  1,000 characters, capped at eight per posting, so they are a floor, not a census.
- Relevance and skill extraction are model judgments with bounded corrections;
  they are validated against source excerpts but are not statistically calibrated.
- Daily/hourly provider limits apply. Groq's free tier allows 8,000 tokens/minute,
  so a full run spends much of its wall time waiting between batches; the retry
  helper honors the provider's retry hint for temporary TPM limits.
- Confidence is a heuristic ceiling based on supporting posting counts, not a
  statistical interval. Outlook is a demand proxy; candidate supply is unmeasured.
- Salary statistics require an explicit currency and pay period and are omitted
  when those are missing or inferred; no FX conversion or annualization.
- `MemorySaver` keeps checkpoints in process memory. A restart loses resumable
  threads; this is intentional for the assessment. The web app surfaces this as a
  "run not found" error on a paused thread and asks for a new search.
- The web app has no authentication and keeps run state only in browser memory.
  Refreshing the page discards the current result; there is no run history.
- Browser calls go to the API directly (no Vercel proxy), so the API must expose
  CORS for the web origin and end requests within the browser's network timeout.
