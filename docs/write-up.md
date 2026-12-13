# Talent Market Scout — design note

A hiring manager submits a request (role, location, optional constraints). The
service researches real job adverts for that request and returns a JSON brief plus
a rendered Markdown report. Everything below is implemented in TypeScript with
LangGraph, LangChain, Zod, Express and the Adzuna jobs API.

## Graph and routing

```mermaid
flowchart TD
  START --> assessClarity
  assessClarity -->|clear| planSearch
  assessClarity -->|unclear, attempts < 2| clarify
  assessClarity -->|unclear after 2 rounds| END
  clarify --> assessClarity
  planSearch --> searchJobs
  searchJobs -->|error| END
  searchJobs --> normalizePostings --> filterPostings --> checkSufficiency
  checkSufficiency -->|fetch_next_page| fetchNextPage --> normalizePostings
  checkSufficiency -->|broaden_search| broadenSearch --> normalizePostings
  checkSufficiency -->|analyse| extractSkills
  checkSufficiency -->|budget/query exhausted| END
  extractSkills --> aggregateSkills --> marketStatistics --> generateBrief --> END
```

`assessClarity` decides whether the role and location are specific enough. A vague
request pauses for one to three questions; answers are fed back into the same
thread, and a second assessment either continues or ends honestly as
`needs_information`. `checkSufficiency` owns the search budget: at most four
server-controlled calls, at most two title-variant broadenings, and pagination and
broadening share the same budget. Exhaustion is a normal end, reported as
`limited_evidence`, not an error.

## State and pause/resume

`ScoutState` is a LangGraph `StateSchema` with Zod fields for the request,
clarification history and attempts, the search plan/progress/decision, normalized
postings, relevance splits, per-posting skills, skill frequencies, market
statistics, and the validated brief. Nodes declare the slice they return, e.g.
`Pick<ScoutStateData, "postingSkills" | "skillInputTruncatedIds">`, so the compiler
catches accidental state writes.

The graph is compiled with `MemorySaver`. `POST /requests` creates a thread and
returns `awaiting_clarification` at the `interrupt()` inside `clarify`;
`POST /requests/:id/resume` continues it with `new Command({ resume: answer })`.
A restart loses resumable threads — an accepted assessment trade-off.

## Where TypeScript does the work

Models are used only for judgment: clarity, planning, relevance, skill names, and
narrative. TypeScript owns deduplication, counts, percentages, alias merging,
confidence ceilings, salary statistics, schema validation, and all evidence
resolution. Zod schemas are strict objects; types are inferred, never parallel
interfaces, and malformed model output fails validation rather than entering state.

Evidence is selected, not written. Relevance returns `basis` plus a posting-scoped
`evidenceId`; skills return a skill name plus a description-excerpt ID. The server
retrieves the exact source slice, checks the name appears as a whole term, and
rejects unknown or cross-posting IDs. Corrections resend only unresolved postings,
at most twice per original batch, and accepted records are locked.

## Confidence, salaries and outlook

Insight confidence is a ceiling from supporting postings: High at 50+, Medium at
10+, otherwise Low; skill insights are capped at Medium because extraction is
capped. Salary statistics require an explicit currency and pay period, exclude
predicted or unknown-source pay, and never convert currencies. A pay band is
recommended only with at least five fully bounded, comparable postings (q1–q3 by
linear interpolation); otherwise `salaryBand` is `null` with a stated reason.
Outlook is a demand proxy: below 20 postings is Competitive; 100+ postings with
20+ employers and half recent is Hard to fill; otherwise three or fewer employers
is Favourable; the rest is Competitive. Candidate supply is never inferred.

## Failure handling

- **Jobs API**: HTTP errors, timeouts, and malformed payloads are bounded and
  return `502 search_failed` with a typed code while preserving earlier evidence.
- **Rate limits**: temporary tokens-per-minute 429s retry using the longer of the
  provider header and body hint, capped at 60 seconds and two retries per call.
  Daily-quota exhaustion is not retried; it surfaces as a provider error.
- **Model output**: invalid IDs, missing/duplicate postings, and unsupported skill
  names trigger targeted correction, then a typed error with diagnostics.
- **Sparse or large sets**: zero/few results end as `limited_evidence`; more than
  200 postings are processed in fixed batches; missing or mixed salaries never
  produce fake statistics.
- **Credentials**: published source links drop Adzuna's `utm_source` application
  ID, and saved evidence is redacted.

## Evidence from real runs

`samples/clear/` (Data Analyst, Bangalore): 50 postings retrieved, 13 relevant,
valid brief, `limited_evidence`. `samples/ambiguous/` (Engineer, Texas): two
questions, resumed as a statewide Software Engineer search, 50 retrieved, 24
relevant, valid brief with a Competitive outlook. Both used one Adzuna call; each
folder contains the request, response, validated JSON, Markdown, redacted state,
and run notes. The test suite has 326 API tests.

## Next steps

Add the minimal web flow (submit, clarify, download), swap `MemorySaver` for a
persistent checkpointer, introduce a provider adapter so the pipeline is not tied
to Adzuna, and build a small labelled relevance/skill set to measure model changes
instead of relying on spot checks.
