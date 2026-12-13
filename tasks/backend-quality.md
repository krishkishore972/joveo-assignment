# Backend finish gate

## Relevance and skill instructions

Baseline: `.local/adzuna/graph-data-analyst-bangalore-1797146295072.json`.
The original live run completed, but these judgments need a model replay.
Do not overwrite the baseline run.

Request: Data Analyst in Bangalore, without seniority or domain restrictions.

| Saved posting | Baseline | Reviewed replay expectation |
| --- | --- | --- |
| Clinical Data Analyst II (`6000805333`) | Excluded for clinical specialization | Include: resolving data discrepancies and data cleaning are visible; no requested domain restriction |
| AML/KYC MI & Reporting (`5998138358`) | Included | Include: visible data analytics, dashboards, and reporting automation |
| Senior Product Analyst (`6001443804`) | Excluded for product specialization | Exclude for insufficient visible duties, not domain; snippet is company background |
| Business and Growth Analyst (`5997830362`) | Included | Exclude: adjacent title plus company background does not establish equivalent duties |
| Sr. Data Analyst (`6000814523`) | Included | Exclude: visible procurement coordination responsibilities contradict the title |
| Salesforce Data & Reporting Analyst (`5996255177`) | Included, no skills | Include; extract Salesforce with a verbatim duty quote |

These are manually reviewed expectations for visible snippets, not claims about
the unseen full ads. Revisit them if additional evidence contradicts them.
An unrestricted seniority request does not exclude senior individual contributors.

Changes:
- Responsibilities-first rubric distinguishes direct-role and adjacent titles,
  domain specializations, requested restrictions, and title/body conflicts.
- Skill instructions cover platforms in duties, scan all supplied text, and
  prioritize concrete tools/languages/platforms within the eight-skill cap.
- Exact-ID, verbatim-quote, whole-term, and bounded-correction safeguards remain.
  No dictionary fallback or additional model pass was introduced.

Verification: all 305 API tests, typecheck, and build pass. Prompt-contract checks
verify the instructions sent to the provider; simulated answers do **not** prove
that the real model now follows the rubric. No live calls made for this slice.

## Required edge cases: offline evidence

| Requirement | Coverage |
| --- | --- |
| Vague answers, clarification limit, correct-thread resume | `graph.test.ts`, `app.test.ts`, `assess-clarity.test.ts` |
| Zero/few jobs, limited-evidence output | `graph.test.ts`, `build-brief.test.ts`, `generate-brief.test.ts` |
| More than 200 postings | `filter-postings.test.ts`, `extract-skills.test.ts` (201 postings) |
| Duplicate pages, bounded broadening and total budget | `graph.test.ts`, `search-sufficiency.test.ts`, `broaden-search.test.ts` |
| Missing, predicted, invalid, mixed-context salaries | `market-statistics.test.ts`, `brief-schema.test.ts`, `build-brief.test.ts` |
| Jobs API timeout/network/429/invalid response | `adzuna-client.test.ts`, search-node tests, `graph.test.ts`, `app.test.ts` |
| Malformed relevance/skills/brief and bounded correction | Node tests plus graph/API failure checkpoints |
| Temporary Groq TPM recovery vs permanent quota failure | `groq-retry.test.ts`, `app.test.ts` |
| JSON/Markdown agreement, unsafe text/source URLs | `render-brief.test.ts`, `app.test.ts`, `brief-schema.test.ts` |

Jobs API failures surface immediately without automatic retries; temporary Groq
TPM retries are separately bounded. Offline coverage does not mean all real
upstream failures were triggered.

## Approved Groq-only replay result

Evidence: `.local/verification/backend-quality-replay-1797146998657.json`.
Replayed the saved fifty postings with a sixteen-attempt Groq HTTP cap.
Actual usage: thirteen Groq HTTP attempts, zero Adzuna calls. The initial local
script launch failed before provider access due to module format; the `.mts`
launch performed the recorded replay.

Relevance finished with eighteen included/thirty-two excluded. Four of the six
reviewed cases agreed with expectations: clinical and AML/KYC included, misleading
procurement title excluded, Salesforce reporting included. Product Analyst and
Business/Growth Analyst were still included despite company-background-only
snippets. The stricter adjacent-title policy is not yet reliable.

Extraction then stopped on a five-posting batch after all three allowed
structured-output attempts failed validation:
- First output omitted “and” from one purported verbatim quote.
- Later outputs replaced ASCII hyphens with non-breaking hyphens in SQL/Power BI
  supporting quotes; exact-source validation correctly rejected them.
- The response also used “End-to-End Testing” as a name where the source says
  “End-to-End (E2E) Testing”; the whole-term check still needs to pass after quote
  correction.

No fresh brief was produced, and Salesforce skill recovery was not established.
The failed batch outputs and completed relevance results are preserved locally.
Do not treat this as a quality pass or overwrite the original successful brief.
Next fix should make corrective feedback identify the exact offending records and
encourage minimal literal quotes, without fuzzy quote acceptance or silently
replacing the model's evidence. No further provider calls were made.

## Offline follow-up: evidence checks and corrective feedback

Implemented after the failed replay:
- Every relevance decision now returns `basis` (`title`, `description`, `none`)
  and nullable `evidence`. Included postings cannot use `none`.
- Description evidence must be a literal substring of the supplied description.
  Title evidence must copy the full title. For inclusion, title-only support must
  match the plan's primary role, allowing common seniority prefixes and a trailing
  level. An adjacent role needs description evidence or must be excluded.
- Invalid evidence feedback identifies each posting ID and rejection reason.
  This checks provenance, not the semantic relevance of arbitrary quoted text;
  company background copied verbatim can still require model/manual review.
- Skill feedback identifies missing/duplicate/unknown IDs and every invalid
  skill's posting ID, name, and problems. Quote and name errors are reported
  together instead of hiding later errors behind the first failure.
- Skill instructions prefer minimal literal quotes, preserve punctuation, and
  require exact names such as “End-to-End (E2E) Testing”.

Two corrective attempts remain the maximum; failed outputs remain available in
private error diagnostics. There is no fuzzy matching, automatic quote repair,
extra model pass, or new provider call.

Verification: all 313 API tests pass; typecheck/build pass; `git diff --check`
is clean. Graph/API simulated providers use the updated internal relevance
contract. The public HTTP response shape is unchanged.
Real-model quality remains unverified until another explicitly approved replay.

## Second Groq-only replay and targeted-correction fix

The user continued after the evidence-check slice; a second saved-posting replay
used ten Groq HTTP attempts under the same sixteen-attempt cap and zero Adzuna
calls. Evidence:
`.local/verification/backend-quality-replay-1797148661758.json`.
Configured credentials, including encoded values, are absent from the saved file.

Relevance stopped on its second twenty-five-posting batch. All IDs were present,
but different evidence failures appeared each time the model rewrote the batch:
two adjacent titles used title-only support, then other adjacent titles did, then
one GIS quote stitched separate clauses with invented ellipses. Final validation
correctly rejected that quote. No complete relevance result, skills result, or
new brief was produced. This is not a second quality pass.

Offline fix:
- Relevance and skill nodes retain individually validated records within each
  original batch. Correction requests contain only unresolved posting IDs.
- Unique, supported records can be retained when other expected records are
  missing, duplicated, or have invalid evidence. A response containing unknown IDs
  is rejected for that correction request; it cannot overwrite an accepted record.
- Schema-invalid responses remain rejected in full. Literal evidence checks are
  unchanged; no stitched or altered quote is repaired or accepted.
- Original input order is restored when combining records. The original batch
  still has only one initial call plus at most two corrective calls, not a fresh
  retry budget for each unresolved posting.
- Relevance instructions explicitly disallow ellipsis-stitched quotes.

All 315 API tests, typecheck/build, and `git diff --check` pass. Offline regressions
cover shrinking correction requests, preserving accepted records, attempted
rewrites, and stable result ordering. No live calls were made after this fix.
The targeted-correction behavior still needs an approved real-model replay.

## Third Groq-only replay: targeted recovery verified, quote copying still fails

Evidence: `.local/verification/backend-quality-replay-1797148977971.json`.
The user approved continuation. Actual usage: ten Groq HTTP attempts, zero
Adzuna calls, under the same sixteen-attempt cap.

The second relevance batch had one invalid GIS posting (`5998119869`).
Correction expected-ID sets shrank from twenty-five IDs to that single ID for
both corrective attempts. Previously validated records were not resubmitted.
This verifies the targeted-correction mechanism against real model traffic.

The remaining posting still returned a quote assembled from separate clauses
using invented ellipses, despite contiguous-quote instructions. All three outputs
were rejected correctly. No complete relevance result, skill evaluation, or
new brief was produced; the quality gate remains open.

Recommended next design change (not implemented): give the model application-
supplied source excerpts with IDs and have it select an ID instead of generating
the quotation text. TypeScript can retrieve the exact excerpt and validate
selection against that posting. This preserves source provenance without fuzzy
matching or treating an invented quotation as valid. Semantic relevance would
still require review. Do not spend another replay simply repeating the same prompt.

## Source-excerpt ID selection: implemented offline

Both model response contracts now use `evidenceId` instead of generated quote
strings. `source-excerpts.ts` creates stable posting-scoped IDs for exact,
contiguous source slices. IDs are checked against the current posting, never
looked up globally or trusted as a new quote.

- Relevance: title selection uses the supplied title ID; direct-role restrictions
  remain. Description selection uses source excerpts of up to 1000 characters,
  avoiding duplication of ordinary provider snippets. `none` requires a null ID.
- Skills: description-only excerpts cover the existing 1000-character prefix.
  Windows are at most 160 characters, overlapping by 80 so supported names of up
  to 80 characters remain available across chunk boundaries.
- The model still copies a skill name, which must appear as a whole term in the
  selected source excerpt. TypeScript resolves the selected ID into the exact
  stored `evidence` string; the checkpoint/public brief formats are unchanged.
- Unknown/cross-posting IDs and old quote-writing skill payloads are rejected.
  Invalid selections identify the affected records in corrective feedback.
- Accepted records stay locked; corrections resend unresolved IDs only, under
  the same original-batch budget of at most two corrections.

All 322 API tests, typecheck/build, and `git diff --check` pass. Tests cover the GIS
selection path, source punctuation, chunk boundaries, posting isolation, existing
skill-name checks, graph/API flows, and targeted recovery.
No provider calls or web UI changes were made for this slice.

This removes model-written quotation text from the evidence path; it does not
prove that the model selects a semantically relevant excerpt or every visible
skill. A fresh explicitly approved Groq-only replay remains necessary.

## Source-ID replay result

Evidence: `.local/verification/backend-quality-replay-1797153313627.json`.
The user approved continuation. Actual usage: nine Groq HTTP attempts, zero
Adzuna calls, under the sixteen-attempt cap. Configured credentials, including
encoded values, are absent from the saved evidence.

Relevance completed: ten included/forty excluded. All accepted selections passed
source-ID validation. Five of the six reviewed labels matched expectations:
clinical and AML/KYC included; product-company boilerplate, business/growth
boilerplate, and procurement excluded. Salesforce reporting remained incorrectly
excluded as platform-specific rather than evaluated by its visible duties.
This remains a semantic policy failure, not a source-reference failure.

The replay stopped during skill extraction with a Groq TPM 429:
limit 8000, used 5969, requested 3787, retry hint 13.17 seconds. The exception's
LangChain name was `RateLimitQuotaExhaustedError`, but its message describes a
temporary tokens-per-minute limit, not demonstrated daily quota exhaustion.
Per-attempt retry timing was not captured, so the exact retry history is unknown.
No completed extraction or new brief was produced. No automatic rerun.

Next: resolve platform-specific analytical-role consistency, inspect request/retry
budgets, and use targeted saved-data checks rather than repeating the full search.
The original successful brief remains intact; backend quality sign-off is open.

## Retry and request-budget findings

Measured offline with a stubbed transport (no provider calls): a 25-posting
relevance request is about 5.9k tokens of body text and a 5-posting skills request
about 2.4k, against an 8,000 tokens-per-minute limit. Payload size was not the
fault; per-call recovery was.

The 429 evidence showed `retry-after` values from Groq's header (1-6 seconds)
that were much shorter than the provider's own body hint (13-36 seconds). The
old helper trusted the header when present, retried twice too early, and gave up
while the minute window was still exhausted. `temporaryTpmDelay` now waits for
the longer of the header and body hint, still capped at 60 seconds and two
retries. Tests cover both directions, including a header that would otherwise
short-circuit the budget.

## Source-ID replay, completed

A fresh 16-attempt, Groq-only replay ran relevance and then exhausted the attempt
cap during the final skills batch: 16 HTTP attempts, every 429 recovered using
the corrected hint (35.5s, 18.9s, 16.1s, ...), zero Adzuna calls. Relevance
returned 11 included/39 excluded and matched all six reviewed labels, including
Salesforce reporting, which the new platform-specialization rule admits on its
analytical duties. Evidence:
`.local/verification/backend-quality-replay-1797153989992.json`.

The first resumed skills run then failed a real validation case: the model
attached "data analytics" to excerpt `160`, while the phrase sits at offset 157
inside excerpt `80`. The corrective feedback reported only `skill_name_not_in_quote`,
so the model repeated the same near-miss. Feedback now includes `selectedText`,
the exact text of the rejected excerpt, and the system prompt explains how to
repair it. This shows the strict evidence check working; it was a feedback defect,
not a validation defect.

The final resumed run completed: 8 HTTP attempts (two recovered 429s), zero
Adzuna calls, 11 relevant/39 excluded, 6/6 reviewed labels, Salesforce recovered
as a skill, and a validated brief whose JSON re-parsed to the same object as the
generated Markdown source. Evidence:
`.local/verification/backend-quality-replay-1797154241987.json`,
with `.brief.json` and `.brief.md` beside it. Configured credentials, raw and
URL-encoded, are absent from all three files. The brief keeps salary as
unsupported because no verified currency/period group is available, and caps
skill confidence at Low for a two-posting mention.

Resume mode lives in the local replay script only; the API and graph are
unchanged. Verification resumed from saved relevance output, so this is not a
fresh jobs search; the original live run remains the integrated search evidence.

## Sample runs through the HTTP API: complete

Two sample runs were made through the real API with one Adzuna call each and no
broadening.

- Clear request (`Data Analyst`, `Bangalore`): HTTP 201 `limited_evidence`, 50
  retrieved, 13 relevant/37 excluded, validated brief, 22 Groq HTTP attempts
  including TPM waits, no graph errors.
- Ambiguous request (`Engineer`, `Texas`): the API paused and asked which
  engineering discipline and whether Texas meant a city or the state. The answer
  "Software Engineer ... statewide Texas" resumed the same thread, produced a
  `us` plan, 50 retrieved, 24 relevant/26 excluded, validated brief, and a
  `Competitive` outlook with reason. 37 attempts after one retry at a larger cap.
- Both briefs omit salary (no verified currency/period) and cite every source.

During sample packaging, the rendered Markdown exposed Adzuna's `utm_source`
application ID in source links; the redacted JSON did not. `normalizePostings`
now removes that parameter, with a regression test, and the committed sample
files were cleaned to match production behavior. This was a real credential-leak
path for any published brief, not only the samples.

Partial runs before the successful pair are documented above. The provider key
replacement was ineffective at first because both keys belonged to the same
organization; a key from a different organization cleared the daily limit.

A full run costs roughly 20-25k tokens at 8,000 TPM, mostly because each batch
must wait for the minute window. Attempts are a safety cap, not a failure signal.

## Remaining before backend sign-off

- [x] Resolve failures observed in the approved Groq-only replay and re-evaluate
  using saved postings, not another jobs call (final resumed run: 6/6 labels,
  validated brief, 8 Groq attempts, zero Adzuna calls).
- [ ] Package two real samples, including actual clarification/resume, with
  safe traceable source links.
- [ ] Clean-install/build/test verification and secret/PDF exclusion check.

Web UI remains paused. Written submission and video deliverables are separate.
