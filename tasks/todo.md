# Talent Market Scout — execution checklist

Follow in order. `[x]` means implemented **and verified**, not merely drafted.
Record actual verification results under each task as work proceeds.
File paths below are proposed locations, not claims that files already exist.

## Tonight — working real-data search

### 1. Verify the Express foundation — 30 minutes
- [ ] API typecheck/build pass; `/health` returns HTTP 200 and expected JSON.
- [ ] Root development workflow starts web on 3000 and API on 4000.
- Verify: `pnpm --filter api check-types`, `pnpm --filter api build`, and
  `curl --fail http://localhost:4000/health` against the running server.
- Dependencies: none. Scope: small; `apps/api/{src/index.ts,tsconfig.json,turbo.json}`.

### 2. Prove provider access and protect secrets — 30–60 minutes
- [ ] One real jobs API request returns usable postings for a supported location.
- [ ] One LLM call demonstrates tool calling and Zod structured output.
- [ ] Document required variables in `.env.example`; verify local keys and the
  assessment PDF are excluded from Git tracking.
- Verify: server-side smoke calls; inspect staged/tracked paths without exposing keys.
- Dependencies: 1 and user-provided provider decisions.
- Scope: medium; API package, environment loader, provider clients, ignore/example files.

### 3. Define state and request contracts — 45 minutes
- [ ] Typed graph state covers intake, clarification history, plan, postings,
  retry counts, evidence, errors/warnings, and final output.
- [ ] Zod schemas reject invalid requests and constrain report/outlook values.
- Verify: schema tests for valid and invalid inputs; API typecheck.
- Dependencies: 2. Scope: small; `src/agent/state.ts`, `schemas.ts`, and schema tests.

### 4. Complete clarification and resume — 75 minutes
- [x] Clear request skips questions; ambiguous request interrupts with 1–3 questions.
- [x] Answers resume the same thread using `Command`; repeated vague answers
  cannot loop indefinitely.
- [x] Start/resume API responses expose a stable run ID and a consistent status.
- Verify: workflow tests with a deterministic model stub plus a real manual
  ambiguous-request run.
- Dependencies: 3. Scope: medium; graph, clarification node, run routes, workflow tests.

### Checkpoint A
- [ ] Health and typechecks pass; clear and ambiguous requests take different routes.
- [ ] Pause/resume behavior is demonstrated and explained to the user.

### 5. Fetch real postings through the model-bound tool — 60 minutes
- [x] Search plan includes title variants, location, date range, and target sample size.
- [x] Model invokes a LangChain jobs tool; tool arguments and responses are validated.
- [x] Normalized postings retain source IDs, URLs, employer, date, text, and salary metadata.
- Verify: tool tests and a real API-backed search with recorded non-secret evidence.
- Dependencies: 4. Scope: medium; search node, jobs tool/client, posting schema, tests.

### 6. Filter results and bound broadening — 60 minutes
- [x] Remove duplicates and irrelevant results; define/document relevance and
  sufficient-sample criteria.
- [x] Conditional edges broaden at most twice and accumulate unique evidence.
- [x] Zero/few results still reach an honest limited-evidence outcome.
- Verify: fixtures for duplicates, irrelevant results, sufficiency, and retry exhaustion.
- Dependencies: 5. Scope: medium; normalization, sufficiency routing, broadening, tests.

### Checkpoint B — tonight's target
- [ ] Clear and ambiguous requests both reach real job results.
- [x] No unbounded clarification, model-tool, or search loops.

Both clear and ambiguous HTTP/graph flows have completed offline using saved
real postings and simulated providers. Fresh live-provider verification of
both paths after the budget/broadening changes has not been run or approved.

## Tomorrow morning — complete the brief

### 7. Extract skills in bounded batches — 60 minutes
- [x] Structured LLM extraction links skills to posting IDs; ignores instructions
  embedded in job text.
- [x] More than 200 postings are split into bounded batches; shorter text/token
  limits also protect against oversized individual descriptions.
- [x] Merge aliases and count each skill once per posting.
- Verify: 201+ posting fixture, alias/count tests, and malformed extraction handling.
- Dependencies: 6. Scope: medium; extraction schemas, batch analysis, merge logic, tests.

### 8. Compute market statistics — 60 minutes
- [x] Calculate sample size, recency, top employers, and salary disclosure share.
- [x] Compute salary median and middle 50% from comparable values; document
  range-midpoint/annualization rules and distinguish estimated pay.
- [x] Unknown currencies/periods or missing pay never produce fake statistics.
- Verify: deterministic tests for quartiles, missing values, hourly/annual
  normalization, mixed currencies, and empty samples.
- Dependencies: 6; integrate with 7 before Task 9.
- Scope: small; statistics module, salary normalization, tests.

### 9. Generate validated JSON and Markdown — 60 minutes
Generation, checkpoint state, graph wiring, and inline JSON/Markdown API outputs
are implemented and verified offline. One complete live limited-evidence run
also passed; relevance/extraction quality still needs review before submission.
- [x] Brief contains summary, supported insights/counts/confidence, recommendations,
  exactly one outlook/reason, and full run notes.
- [x] Define confidence thresholds and outlook heuristics; preserve source evidence
  and distinguish sample demand from candidate supply.
- [x] JSON is schema-validated; Markdown is rendered from the same object;
  missing evidence produces caveats/null recommendations, not invented values.
- Verify: complete and sparse report fixtures, schema tests, and one real end-to-end run.
- Dependencies: 7–8. Scope: medium; report schema, generation node, renderer/API response, tests.
- Graph integration verification covers target-met, sparse/empty evidence,
  clarification/resume, checkpointed briefs, and malformed-output failures.
  Generation failures retain computed evidence and do not expose raw model output.
  Integration checks used simulated providers; the separately approved live
  verification below used one Adzuna call.
- Final integration checks: all 302 API tests pass; API typecheck/build pass;
  `git diff --check` is clean.
- Complete live run: HTTP 201 limited_evidence, one Adzuna call, 50 unique
  retrieved/14 relevant/36 excluded, no pending nodes or graph errors. Saved brief
  schema, checkpoint equality, and JSON/Markdown agreement verified offline.
  Evidence: `.local/adzuna/graph-data-analyst-bangalore-1797146295072.json`;
  sibling `data-analyst-bangalore-1797146295072.brief.{json,md}` exports.
  No configured credentials found in these three files. Null salary band is
  expected; currency/period context is missing. Relevance consistency and omitted
  explicit skills need review using saved data, not another jobs request.

### Checkpoint C — by noon
- [x] Real input produces traceable JSON and Markdown output.
- [ ] If core is late, defer UI/deployment before cutting any assignment requirement.

## Tomorrow afternoon — reliability and deliverables

### 10. Prove required failure handling — 2 hours
- [x] Jobs API 429s, timeouts, and errors have bounded recovery and useful warnings.
- [x] Malformed model output has bounded retries; request errors do not crash the server.
- [x] Regression suite covers vague answers, zero/few jobs, 201+ jobs, salary gaps,
  retry exhaustion, and resuming the correct thread.
- Verify: add/run the API's Vitest test script; API build/typecheck and real smoke run.
- Dependencies: 9. Scope: medium per iteration; split tests/fixes into focused changes.
- Offline evidence map and remaining quality gate: `tasks/backend-quality.md`.
  Jobs failures surface as sanitized 502 outcomes without automatic retries.
  Latest checks: 305 API tests pass, typecheck/build pass. Relevance and skill
  instruction refinements have prompt-contract checks, not a fresh Groq evaluation.
  No provider calls or web UI changes made in this slice.
- Approved quality replay subsequently used 13 Groq HTTP attempts and zero Adzuna
  calls. Relevance completed (18 included/32 excluded) but matched only 4/6
  manually reviewed cases. Skill extraction exhausted bounded correction because
  quote text was altered (omitted conjunction, changed hyphens); no new brief.
  Evidence: `.local/verification/backend-quality-replay-1797146998657.json`.
  Quality gate remains open; see `tasks/backend-quality.md`. No automatic rerun.
- Offline replay follow-up: relevance decisions require literal evidence with an
  explicit title/description/none basis; adjacent titles cannot be included on
  title evidence alone. Skill correction feedback identifies every offending ID,
  name, and quote/name violation, including Unicode punctuation mismatches.
  Exact evidence validation and two-correction bounds remain unchanged.
  All 313 tests, API typecheck/build, and `git diff --check` pass.
  No provider calls or web UI changes; another approved replay is still needed.
- The subsequent continuation replay used 10 Groq HTTP attempts and zero Adzuna
  calls, then stopped at relevance evidence validation (second batch). Whole-batch
  corrections introduced different errors, ending with an ellipsis-stitched quote.
  Evidence: `.local/verification/backend-quality-replay-1797148661758.json`.
  No new brief; configured credentials absent from saved evidence.
- Targeted-correction fix verified offline: retain valid records; resend only
  unresolved IDs; preserve original order; reject unknown IDs and attempted
  rewrites. One initial call plus at most two corrections per original batch
  remains enforced. All 315 tests, API typecheck/build, and `git diff --check`
  pass. No live calls after this fix; quality sign-off remains open.
- Targeted recovery was then replayed with user approval: 10 Groq HTTP attempts,
  zero Adzuna calls. Requests correctly shrank from 25 postings to one unresolved
  GIS posting; both corrections still generated ellipsis-stitched quotations.
  Evidence validation stopped the run before skills/brief generation.
  Evidence: `.local/verification/backend-quality-replay-1797148977971.json`.
  Next proposed change is source-excerpt ID selection rather than quote generation;
  it is not implemented yet. Do not repeat the unchanged prompt.
- Implemented the proposed source-selection change offline: both relevance and
  skill model outputs select posting-scoped evidence IDs. TypeScript resolves
  skill IDs into exact source quotes; stored evidence and public report formats
  are unchanged. Unknown/cross-posting IDs are rejected, whole-term name checks
  and bounded targeted corrections remain. Relevance uses 1000-character source
  windows; skills use 160-character windows with 80-character overlap over the
  existing 1000-character prefix.
  All 322 API tests, typecheck/build, and `git diff --check` pass.
  No provider calls or web UI changes. Fresh model evaluation remains open.
- Approved source-ID replay used 9 Groq HTTP attempts and zero Adzuna calls.
  Relevance completed (10 included/40 excluded), matching 5/6 reviewed cases.
  Salesforce reporting was incorrectly excluded as platform-specific. Skill
  extraction stopped on Groq TPM 429 (8000 limit); no new brief or completed
  extraction. Evidence:
  `.local/verification/backend-quality-replay-1797153313627.json`.
- Follow-up fixes: recovery now waits for the longer of Groq's `retry-after`
  header and body hint (still ≤60s, two retries); relevance rubric admits
  platform-specific analytical work (Salesforce reporting) while keeping
  sales/admin roles out; skill corrective feedback now includes the exact text
  of the rejected excerpt. 325 API tests, typecheck/build, and diff check pass.
- Completed resumed replay (16-attempt cap, Groq only): 8 HTTP attempts, zero
  Adzuna calls, 11 relevant/39 excluded, 6/6 reviewed cases, Salesforce skill
  recovered, validated JSON/Markdown brief. Evidence:
  `.local/verification/backend-quality-replay-1797154241987.json` (+ `.brief`
  files). Credentials absent from all three outputs. Backend end-to-end quality
  is verified on saved postings; two real samples, clean-setup checks, docs,
  walkthrough, and the web UI remain.
- Live sample runs through the HTTP API are blocked on Groq's daily token limit:
  192,732/200,000 used. Clear run reached 50 retrieved/15 relevant before the
  16-attempt cap; ambiguous run produced real clarification questions (Engineer,
  Texas), planned `us`/Texas software titles, reached 50 retrieved/22 relevant,
  then hit TPD on the 32-attempt rerun. Partial sample outputs deleted. Retry
  daily reset: rerun both with 1 Adzuna call and 32 Groq attempts each.

### 11. Add the minimal web flow — 1 hour, optional
- [ ] User submits a request, answers clarification questions, and sees completion/errors.
- [ ] Run ID survives clarification; JSON/Markdown downloads work; API keys stay server-side.
- [ ] Connect web/API using a same-origin proxy or explicit development-origin policy.
- Verify: browser walkthrough of both request paths; web build/typecheck.
- Dependencies: 10. Scope: medium; page, API client/proxy, report/download components.
- Fallback: retain and document a working CLI/API walkthrough if time is short.

### 12. Save two real sample runs — 45 minutes
- [x] `samples/clear/` contains input, final JSON/Markdown, and run notes.
- [x] `samples/ambiguous/` also contains actual clarification questions/answers.
- [x] Both use real postings with traceable evidence and no credentials.
- Completed with a 1-call Adzuna budget per run: clear 50 retrieved/13 relevant
  (22 Groq attempts); ambiguous asked two questions, resumed, 50 retrieved/24
  relevant (37 attempts). Source links drop the Adzuna `utm_source` application ID.
- Verify: both `brief.json` files pass `marketBriefSchema`; re-rendering each with
  `renderBrief` reproduces the committed `brief.md` byte-for-byte, and
  `response.markdown` equals it. A repaired URL artifact (a stray `]` left by the
  earlier manual `utm_source` strip, which also affected state/response JSON) was
  fixed; 13 sample files now carry no credentials, no `utm_source`, and no stray
  brackets.
- Dependencies: 10; UI is not required. Scope: sample artifacts only.

### 13. Finish setup docs and one-page write-up — 75 minutes
- [x] README matches actual setup, scripts, environment variables, workflow, and limitations.
- [x] Write-up explains graph/state, pause/resume, TypeScript equivalents,
  confidence/outlook choices, failure modes, and next steps.
- [x] Include sample instructions and a graph diagram or readable graph description.
- `docs/write-up.md` has the graph, evidence and failure rules, sample results, and
  next steps in under 800 words.
- Verify: follow setup instructions independently; review write-up length and accuracy.
- Dependencies: 12. Scope: small; `README.md`, `.env.example`, `docs/write-up.md`.

### Checkpoint D — by 6 PM
- [ ] Required code, two sample runs, and written deliverables exist.
- [ ] No optional feature work until final verification completes.

## Tomorrow evening — verify and submit

### 14. Clean-setup and security check — 1 hour
- [x] Install from lockfile in a clean environment; documented build/check/test commands pass.
- [ ] Run a fresh clear request and ambiguous request; inspect numbers and exports.
  Deferred: only one Adzuna call remains, and the committed samples are the live evidence.
- [x] Confirm secrets are not tracked. The assessment PDF **is tracked at HEAD**
  (introduced in `e3fbc54`) and must be purged from history before publication.
- [x] Clean copy of the tree (no `node_modules`, `.env`, `.local`) installs with
  `pnpm install --frozen-lockfile` in 8s; `pnpm check-types`, `pnpm build`,
  `pnpm lint`, and 326 API tests pass. `.env.example` documents every variable.
  Tracked files contain no credential patterns; `.env`, `.local/`, `dist`, and
  `.next/` are ignored. Remaining risk: the 188 KB assessment PDF at HEAD and in
  `e3fbc54`; nothing else untracked or suspicious appears in the tree.
- Verify: record actual command outcomes here; do not claim unrun checks passed.
- Dependencies: 12–13. Scope: verification; focused fixes only.

### 15. Record the walkthrough — 1 hour
- [ ] Record 2–3 minutes covering graph/state, real pause/resume, report evidence,
  and key decisions/limitations without exposing secrets.
- [ ] Watch the recording and verify the share link is accessible to reviewers.
- Verify: user reviews recording and link permissions.
- Dependencies: 14. Scope: recording/link; user action may be required.

### 16. Publish and prepare submission — 2 hours
- [ ] With user authorization, publish/verify the public GitHub repository.
- [ ] Verify repository, write-up, and demo links and prepare the submission message.
- [ ] Optional deployment only if required work is complete and the user authorizes it.
- Verify: reviewer can access links without privileged credentials; repo setup is reproducible.
- Dependencies: 14–15. Scope: publication; never publish the assessment document.

### Final checkpoint — target 10 PM
- [ ] Required implementation and all deliverables ready.
- [ ] User has reviewed outstanding limitations and submission links.
- [ ] Submit by midnight; last two hours reserved for blockers.

## Verification log

- Initial plan creation: no application checks were performed at that point.
- Foundation: API build and typecheck passed; built server `/health` returned 200.
  Combined root web/API startup has not yet been verified.
- Groq: real `.invoke()` returned `GROQ_OK` using `openai/gpt-oss-120b`.
  Environment validation and a model factory are implemented. Jobs API credentials
  and a real jobs fetch are still pending.
- Intake: request schema, validation endpoint, and initial typed graph state exist.
  Full search/analysis/output state is intentionally deferred to those slices.
- Clarity node: 40 automated tests passed and API typecheck passed before the
  final prompt refinement. Real Groq calls returned clear for Data Analyst,
  Bangalore and questions for Engineer, Texas. The first ambiguous response
  missed role ambiguity; the refined prompt was verified live to ask about both
  discipline and location scope. No graph routing, interrupt, or resume yet.
- First graph: `START → assessClarity → END` is implemented in `graph.ts`.
  All 42 tests, API typecheck, and API build passed. A real invocation through
  the graph preserved state and returned both discipline and location questions
  for Engineer, Texas. Conditional routing, checkpointing, interrupt/resume, and
  HTTP graph integration are not implemented yet.
- Clarification pause: conditional routing, `MemorySaver`, `interrupt()`, validated
  resume answers, and a two-round limit are implemented. All 46 tests and API
  typecheck passed, covering clear/ambiguous routing, same-thread resume, vague
  answers, corrected invalid input, and thread isolation. A real Groq graph run
  paused for Engineer, Texas, then resumed with Software engineer in Austin:
  clarity=clear, one history entry, one attempt. HTTP start/resume routes remain
  pending. Checkpoints are in memory and disappear on server restart.
- HTTP start: `POST /requests` validates input, generates a UUID thread ID,
  invokes a shared graph, and returns `ready_for_search`,
  `awaiting_clarification`, or `needs_information`. All 47 tests and API
  typecheck passed. HTTP checks used a simulated provider; no new live Groq
  calls in this slice. The resume endpoint is the next piece.
- HTTP resume: `POST /requests/:threadId/resume` validates `{ answer }`, checks
  the saved thread exists and is paused, and invokes `Command({ resume })` with
  the original thread ID. Missing threads return 404, non-paused threads return
  409, invalid answers return 400. All 52 tests, API typecheck, and build passed.
  A live Groq HTTP start/resume run moved from awaiting_clarification to
  ready_for_search with the same thread ID. No database/auth/idempotency extras.
- Search planning node: added validated title variants, location, posting age
  limit, and target count; state starts with searchPlan=null. Planner uses the
  request plus clarification history and refuses unclear requests. All 58 tests
  and API typecheck passed. A real Groq planning call resolved Engineer, Texas
  plus its answer to software roles in Austin, a 30-day window, and target 100.
  The planner is not connected to graph routing or HTTP responses yet; that is
  the next small piece. No jobs API calls have been implemented.
- Search planning connected: clear requests now route to `planSearch`, then END.
  Both HTTP start/resume responses include searchPlan; paused or unresolved
  requests return null. All 58 tests, API typecheck, and build passed, including
  planning after resume and skipping planning on clarification exhaustion.
  This slice used simulated provider responses, not additional live Groq calls.
- Adzuna configuration: added readAdzunaConfig using the user's existing
  ADZUNA_API_ID and ADZUNA_API_KEY names; updated .env.example. Local validation
  confirms both values are present/non-empty without revealing them. All 65
  tests and API typecheck passed. No authenticated Adzuna requests made;
  service acceptance of the credentials is still unverified.
- Adzuna schemas: defined explicit supported-country search inputs with bounded
  page size and posting age, plus job/page response schemas that tolerate missing
  optional salary/company/location fields and numeric/string predicted-pay flags.
  All 83 tests and API typecheck passed. No network client or live Adzuna calls
  yet. Credential values are not accepted as model/tool input.
- Adzuna page client: searchAdzunaPage validates arguments, uses HTTPS and
  URLSearchParams, reads credentials server-side, enforces a 10-second timeout,
  rejects redirects, validates JSON results, and reports sanitized typed errors.
  It makes one attempt only and is not connected to startup or graph execution.
  All 97 tests and API typecheck passed. Verification used simulated fetch
  responses only; zero authenticated Adzuna calls made.
- First approved live Adzuna search: exactly one HTTP attempt for Data Analyst,
  Bangalore, page 1, 50 results, 30-day window. Provider returned HTTP 400.
  No retry and no fixture saved. Exact rejection details were not retained by
  the sanitized client; credentials and live response schema remain unverified.
  Treat as one trial call spent and consult the Adzuna plan's call ledger.
- Credential verification via direct curl: HTTP 200, `count` 212, five real
  Bangalore postings returned. Credentials are valid; the earlier HTTP 400 was
  not an auth failure. Public spec confirms the client's `sort_by`/`sort_dir`
  values are legal. Two authenticated attempts total; dashboard still shows no
  recorded hits. No further live calls made; client parity with curl still
  unverified.
- Client parity and fixture: found `sort_dir` is rejected by Adzuna in practice
  despite appearing in its published schema. Removed it; `sort_by=date` alone is
  newest-first. The approved client run then returned HTTP 200 with 50 unique
  postings (4 with salary bounds, 0 predicted) and saved a credential-free
  fixture under the now-git-ignored `.local/adzuna/`. Six total authenticated
  attempts; conservatively 19 calls remain.
- Jobs tool wrapper: added createSearchJobsTool using LangChain tool(), the
  existing Adzuna input schema, and an injectable one-page search function.
  Construction does not fetch; invocation preserves sanitized client errors
  without retrying. All 100 tests and API typecheck passed using simulated
  responses only. No model binding, graph changes, or live API calls this slice.
- Search model binding: added createSearchModel, which binds search_jobs to
  Groq without structured-output configuration or executing the tool.
  All 101 tests and API typecheck passed after correcting fake fetch injection.
  The initial test setup accidentally sent one Groq request with a dummy key
  (401); no real credentials or Adzuna calls used. Graph wiring is unchanged.
- Bounded search execution: executeSearch accepts a model AIMessage, requires
  exactly one valid search_jobs call, validates its arguments, and invokes the
  tool once. Invalid/multiple/unknown calls spend no search attempt; sanitized
  client failures propagate without retry. All 108 tests and API typecheck pass.
  No live API calls or graph changes. This bounds one handler invocation, not
  the eventual whole-run budget; graph-level budgeting remains to be wired.
- Search planning prerequisite: searchPlan now requires a supported lowercase
  country code, reusing the Adzuna input schema's country enum. Planning prompt
  includes India/US examples rather than a hardcoded country default. Updated
  simulated planning responses and API expectations. All 111 tests and API
  typecheck pass; no live calls. Search execution is not yet graph-wired.
- Search node: createSearchJobsNode connects the bound model to executeSearch,
  returning searchResponse. It requires a clarified plan and enforces matching
  country/location, an approved title variant, page 1, 50 results, and the planned
  date window before calling the client. All 120 tests and API typecheck pass
  with simulated transports. No live calls; graph/state wiring and whole-run
  budgeting remain for subsequent slices.
- Graph search integration: added nullable searchResponse state and wired
  planSearch → searchJobs → END. createScoutGraph accepts an injected search
  client for offline verification. Both request/resume API responses include the
  page and use search_completed after a successful search (including empty pages).
  Clarification paths make no search calls until clear; checkpointed results
  preserve the page. API tests and graph tests use simulated models/searches.
  All 122 tests pass; API typecheck and build pass. No live calls. README warns
  that clear requests now spend one Adzuna call. Search failures still propagate
  to the existing generic HTTP 500 handler; user-facing failure/run-budget states
  and pagination/broadening are not implemented in this slice.
- Approved real end-to-end check: one Adzuna attempt through POST /requests;
  verification script failed before retaining its summary or new fixture.
  No retry. Offline inspection of the older fixture shows Adzuna embeds app ID
  in utm_source URLs (no access key or Groq key), likely triggering the new
  script's credential guard. Full live-flow success remains unconfirmed.
  Seven authenticated attempts total; conservatively 18 calls remain.
- Offline verification fix: saved a reusable src/scripts/verify-search.ts with
  an explicit --live guard, one-attempt transport, pre-save outcome summary,
  stage-aware sanitized failures, and JSON-safe credential-value redaction.
  Regression checks cover application-ID attribution, encoded/escaped keys,
  overlapping values, and numeric fields. Offline processing preserved 50
  postings in a new redacted local fixture; original fixture left unchanged.
  No-flag invocation refuses network activity. All 126 tests, API typecheck,
  and build pass. No new API calls; whole-flow live success remains unverified.
- Approved live verification succeeded: POST /requests returned HTTP 201 and
  search_completed for Data Analyst, Bangalore, India. Exactly one Adzuna
  attempt; provider count 212; 50 unique postings, 4 with salary bounds and
  none flagged predicted. Redacted fixture saved at
  .local/adzuna/graph-data-analyst-bangalore-1797072173957.json; offline check
  confirms configured credential values are absent. Eight total attempts;
  conservatively 17 calls remain. No retry or additional live searches.
- Posting normalization slice: added jobPostingSchema and normalizePostings.
  Provider fields become consistent camelCase fields; optional missing/blank
  labels become null, predicted-pay flags become boolean/null, and repeated
  Adzuna IDs keep their first copy. Distinct IDs are not fuzzy-merged. Provider
  salary bounds are preserved without inferring currency/pay period.
  All 135 tests and API typecheck pass. Offline normalization of the latest
  redacted fixture retained 50 unique postings, including 4 with salary bounds.
  No API calls. Graph/state integration and relevance filtering remain next.
- Normalized postings state: added postings (default []) to ScoutState and wired
  searchJobs → normalizePostings → END. The pure normalization node returns only
  the postings state update, leaving the raw searchResponse unchanged.
  Checkpoint verification covers normalized deduplication, empty responses,
  and clarification defaults. All 138 tests, API typecheck, and build pass.
  No live calls; API response shape unchanged. Relevance filtering remains next.
- Relevance classifier slice: createFilterPostingsNode uses structured output
  to classify normalized postings against the clarified request and agreed plan.
  Processes batches of at most 25; retains relevant postings and exclusion
  reasons. Rejects missing, duplicate, or invented posting decisions rather than
  silently dropping evidence. Empty input makes no model calls. All 145 tests,
  API typecheck, and build pass using simulated responses, including 201
  postings across nine batches. No live Groq/Adzuna calls. Classifier accuracy
  has not been live-evaluated; graph wiring/state fields remain next.
- Relevance state integration: added relevantPostings and excludedPostings
  (both default []) and wired normalizePostings → filterPostings → END.
  The filter's partial-update type now derives from ScoutStateData.
  Checkpointed relevance results preserve all raw/normalized evidence and
  exclusion reasons; empty and clarification paths keep empty result lists.
  All 146 tests, API typecheck, and build pass using simulated responses.
  No live calls or API response changes. Nonempty live searches now also make
  relevance model calls in batches of 25; sufficiency routing remains next.
- Sufficiency policy slice: decideNextSearch returns a typed/schema-defined
  analyse/fetch_next_page/broaden_search decision using unique relevant count,
  the plan target, current-query page metadata, and attempt counters. Stops at
  four HTTP attempts or after two exhausted broadenings, marking targetMet=false
  when limited. Missing provider counts use full/partial-page evidence; empty
  pages never cause blind pagination. All 158 tests, API typecheck, and build
  pass. No live calls. The helper is not graph-wired yet; counters, accumulation,
  and actual pagination/broadening execution remain subsequent slices.
- Search progress/decision storage: ScoutState now includes searchProgress
  (lastSearch null, searchAttempts 0, broadeningAttempts 0) and searchDecision
  (null). Progress uses validated Adzuna arguments for the actual last search
  and bounded integer counters. Checkpoint round-trip verified with populated
  progress/decision updates. All 164 tests and API typecheck pass. No live calls.
  Storage only: existing search nodes do not populate these new fields yet;
  live attempt accounting, sufficiency-node wiring, and routing remain next.
- Recorded search progress and sufficiency: searchJobs stores validated executed
  arguments, increments attempts only when invoking the search client, and
  checkpoints sanitized Adzuna failures instead of throwing away their count.
  Guard prevents calls after four attempts. Graph conditionally stops on
  searchError; successful searches run normalization/filtering/checkSufficiency.
  The latter stores a decision from relevant counts and actual last-page metadata.
  API returns 502/search_failed with sanitized error for failed searches.
  All 174 tests, API typecheck, and build pass, including checkpointed failures
  and a next-page decision with exactly one API attempt. No live calls.
  Decisions are not executed yet: pagination, cumulative merging, and broadening
  remain next; broadeningAttempts stays unchanged until broadening is implemented.
- Pagination/merge slice: fetchNextPage reuses the last executed query/filters,
  changes only page, counts attempts, and preserves earlier evidence on failure.
  Graph now routes fetch_next_page decisions through fetching, normalization,
  relevance filtering, and sufficiency again. Normalization appends only unseen
  IDs, retaining the first copy. Latest raw response stays separate from
  cumulative normalized/relevant postings. Stops at target, exhausted pages,
  errors, or four attempts. All 184 tests, API typecheck, and build pass,
  covering page-two success, overlap, empty pages, later failure, and budget.
  No live calls. Broadening still ends at its stored decision; not executed yet.
  README warns real runs may spend four calls; the existing live verifier
  remains capped at one and refuses a second page rather than overspending.
- Approved live pagination verification: verifier now accepts an explicit
  --max-calls=1..4 (default 1), logs page/cumulative counts, and saves redacted
  evidence even for failed runs. All 190 tests, API typecheck, and build pass.
  With the approved two-call budget, the full graph fetched page 1 but returned
  HTTP 500 before page 2. Underlying graph error was not captured.
  Used the remaining approved call via the actual fetchNextPage node with the
  saved first-page input. Page 2 returned 50 postings; same query/filters;
  normalization retained 100 unique postings across both pages. Fixture:
  .local/adzuna/pagination-two-pages-1797079080882.json.
  Exactly two Adzuna calls spent; ten total attempts, conservatively 15 remain.
  Pagination/merge verified live, but full graph pagination remains blocked by
  the uncaptured HTTP 500. Diagnose before further feature work/live tests.
- Graph diagnostics/diagnosis: unexpected start/resume errors now retain thread
  IDs and can be observed privately via an injected reportGraphError callback;
  public responses remain generic. The live verifier records redacted exception
  messages and pending checkpoint nodes even after HTTP 500.
  Saved-page validation/normalization passed. Groq-only relevance replay
  reproduced TPM HTTP 429 (8000 limit, 4506 used, 3727 requested).
  Installed AsyncCaller classifies the appended billing URL as quota_message
  before reading the temporary retry hint, preventing configured retries.
  Regression coverage reproduces that provider message and verifies private
  diagnostics plus a retained filterPostings checkpoint without another jobs
  call. All 192 tests, API typecheck, and build pass. Zero Adzuna calls; 15
  conservatively remain. Exact original exception cannot be reconstructed;
  bounded recovery for this reproduced temporary TPM error remains next.
- TPM recovery and incremental relevance fix: invokeWithGroqRetry wraps only
  model invocations (clarity, planning, tool selection, relevance). Recognizes
  temporary TPM 429s despite the billing-link quota classification; honors
  Retry-After or message hints, at most two retries and 60 seconds per wait.
  Oversized TPM requests, daily/auth/quota failures, unusable hints, and unknown
  errors surface without retry. Built-in model retries disabled to avoid nesting.
  Filtering retains existing decisions and batches only unseen posting IDs,
  preserving prior relevant/excluded arrays without mutation. Pagination checks
  assert 100 distinct IDs classified once across two 50-posting pages.
  API simulation verifies temporary TPM recovery without a second jobs fetch.
  Live verifier HTTP deadline raised to 240 seconds to allow bounded model waits.
  All 205 tests, API typecheck, and build pass.
  No live calls made for this fix; conservative Adzuna balance remains 15.
- Approved post-fix real run: exactly two Adzuna calls, pages 1 and 2, 50 each.
  Pagination and merge passed within the full graph (100 unique postings).
  Final result HTTP 500 at filterPostings: batch decisions did not cover every
  posting ID exactly once. Earlier 50 decisions remain checkpointed (11 kept,
  39 excluded), with 50 pending. No terminal TPM error; retry occurrence itself
  was not logged. Rejected decisions are not retained, so mismatch subtype is
  still unknown. Redacted fixture:
  .local/adzuna/graph-data-analyst-bangalore-1797080025159.json.
  Offline check confirms configured credential values absent. No further calls
  or retries; twelve authenticated attempts total, conservatively 13 remain.
  Next: diagnose/recover invalid model coverage using saved pages, retaining
  strict evidence validation rather than silently dropping posting IDs.
- Relevance output diagnostics/recovery: includeRaw retains original model
  content even on schema parse failure. Reports expected/returned counts,
  missing/duplicate/unknown IDs, invalid-schema flag, and finish reason.
  Sends expected IDs plus validation feedback on at most two corrective calls
  per failed batch; never silently accepts missing/extra/duplicate decisions.
  Persistent failure raises RelevanceOutputError with all attempt diagnostics,
  retained by the verifier's redacted private error capture. Earlier successful
  batches/pages are not repeated. TPM retries remain independently bounded.
  All 209 tests, API typecheck, and build pass.
  Groq-only replay from the latest saved checkpoint classified the 50 pending
  postings successfully: 100 total decisions (19 kept, 81 excluded), no
  corrective calls needed. Offline verification confirms every ID decided
  exactly once, all prior decisions unchanged, and configured credentials absent.
  Evidence: .local/adzuna/relevance-replay-1797080439259.json.
  No Adzuna calls; 13 conservatively remain. Exact subtype of the historical
  rejected output remains unknown because it was not saved; live recovery did
  not reproduce it. Full graph search completion still awaits verification.
- Fresh full-graph test with approved two-call cap: fetched pages 1 and 2,
  merged 100 unique postings, and classified every ID exactly once (21 retained,
  79 excluded). No uncaught graph/model errors. Since target=100 relevant was
  unmet, the graph requested page 3; verifier blocked it without HTTP traffic.
  Terminal response 502/search_failed/NETWORK_ERROR reflects this artificial
  cap, not an observed provider failure. Graph counter=3 client invocations;
  actual Adzuna calls=2, blocked=1. Evidence:
  .local/adzuna/graph-data-analyst-bangalore-1797082247893.json.
  Offline credential/coverage checks pass. Fourteen HTTP attempts total;
  conservatively 11 calls remain. Two-page integrated processing is verified,
  but full graph termination at its normal four-call budget is not yet verified.
- Search-milestone completion: added checkpointed maxSearchCalls (validated
  server-side, 1–4, default 4), used by sufficiency and both fetching paths.
  Verifier passes its approved budget into the graph, preserving the transport
  guard defensively. Budget exhaustion now yields normal HTTP 201/200 with
  limited_evidence, searchDecision, and evidenceCounts, without a blocked call.
  Added triedQueries and bounded broadening to unused approved title variants,
  skipping case-only duplicates and preserving geography/date/page size.
  At most two broadenings share the total call budget. No unused variant,
  exhausted queries, or zero/few results terminate with honest limited evidence.
  Prior raw/normalized/relevant data survives overlaps and actual provider errors.
  All 232 tests, API typecheck, and build pass. Verified normal target/budget
  termination, sparse/empty results, broadening exhaustion/failure, and both
  HTTP clear and clarification/resume completion with the same thread/budget.
  Additional offline replay through both HTTP/graph paths used genuine saved
  50+50 Adzuna pages and simulated models; both ended normally with 100 unique
  postings. Evidence:
  .local/verification/search-milestone-1797087897527.json.
  No live Groq/Adzuna calls made; conservative provider allowance remains 11.
  Search milestone is implemented and verified offline; fresh live confirmation
  of the new budget/broadening behavior still requires separate approval.
- Skill extraction slice: added skill-schemas.ts and createExtractSkillsNode.
  Relevant postings only, five per batch, up to eight explicit skills each,
  with 160-character verbatim supporting quotes. Descriptions capped at 1000
  characters and affected IDs flagged. Validation requires one record per
  posting, evidence inside the supplied prefix, and skill names appearing as
  whole terms in their quote. Case/whitespace duplicates count once per posting.
  Up to two corrective calls per bad batch; TPM retries remain independently
  bounded. Persistent failure retains rejected content in SkillExtractionError.
  All 246 tests, API typecheck, and build pass using simulated responses,
  including 201 postings, empty skills/input, malformed output, false evidence,
  whole-term validation, punctuation, and description limits. No live calls.
  This node is not graph-wired yet; state integration, alias merging, and
  aggregate skill frequencies remain subsequent slices. Adzuna allowance
  conservatively remains 11.
- Skill state/graph integration: ScoutState now stores postingSkills and
  skillInputTruncatedIds, both defaulting to empty arrays. The analyse decision
  routes to extractSkills → END after all pagination/broadening, including
  normal limited-evidence completion. Search failures and clarification stops
  skip extraction; empty relevant input makes no model call. Partial-update
  return type derives from ScoutStateData. The verifier now retains
  SkillExtractionError raw diagnostics privately with credential redaction.
  All 250 tests, API typecheck, and build pass. Checkpoints verified for skill
  evidence/truncation flags, once-only extraction after two-page accumulation,
  no relevant postings, and preserved search evidence on extraction failure.
  No live calls or API response changes. Alias merging, aggregate skill counts,
  statistics, and report generation remain pending. Adzuna balance remains
  conservatively 11; actual Groq skill-extraction accuracy is not live-evaluated.
- Skill alias/frequency aggregation: added deterministic aggregateSkills and
  an aggregateSkills graph node after extraction. Explicit alias table merges
  equivalent names only; unknown names use case/whitespace normalization.
  SQL/PostgreSQL/MySQL and C/C++/C# remain distinct. Each canonical skill counts
  once per unique relevant posting, with source posting IDs and two-decimal
  percentages over all relevant postings (including those without skills).
  Requires exact extraction coverage, preserves original names/quotes, and
  checkpoints skillFrequencies. Empty evidence yields no invented rows.
  All 260 tests, API typecheck, and build pass; no live calls or API response
  changes. Adzuna allowance remains conservatively 11. Next: employer/recency
  statistics and comparable, evidence-aware salary summaries.
- Deterministic market-statistics slice: summarizeMarket computes unique-sample
  employer counts/top ten/unknowns, rolling 7/30-day recency with invalid/future
  dates tracked, and evidence-aware salary disclosure/comparable groups.
  Explicit currency/period groups stay separate without FX or annualization;
  ranges use midpoints, single bounds are counted, and quartiles interpolate
  at (n-1)*p. Predicted/unknown-source/missing/invalid/context-free records
  are excluded explicitly. Added nullable salaryCurrency/salaryPeriod to
  normalized postings; Adzuna normalization leaves both null until verified.
  All 268 tests, API typecheck, and build pass. Offline saved-data check used
  21 relevant postings: 19 employers, 17 within 7 days, all within 30 days,
  2 disclosed salaries but 0 comparable records due to unknown unit context.
  Evidence: .local/verification/market-statistics-1797097857611.json.
  No live calls. Statistics are not graph-wired yet; state/node integration
  is next. API shape unchanged; Adzuna allowance remains conservatively 11.
- Market-statistics state/graph integration: added nullable marketStats
  (initial null) and a synchronous marketStatistics node after aggregateSkills.
  Normal target/limited-evidence completion checkpoints relevant-only sample,
  employer, recency, and salary summaries with an observation timestamp.
  Empty relevant samples produce a zero-sample summary; clarification and
  failed search/extraction paths skip statistics. Prior evidence is unchanged.
  All 270 tests, API typecheck, and build pass. Checkpoint coverage verifies
  state persistence, relevant-only denominators, predicted/context-free salary
  handling, empty outcomes, and no fabricated summaries on upstream failure.
  No live calls, new model calls, or API response changes. Remaining work:
  validated brief schema/generation and JSON/Markdown exports, then deliverables.
- Brief contract slice: added marketBriefSchema/MarketBrief with 2–3 summary
  entries, demand/compensation/skills insights, confidence tags/counts/IDs,
  title/salary/top-skill recommendations, exactly one allowed outlook, original
  request and clarification history, run counts/budget/stop reason, assumptions,
  limitations, computed statistics, and HTTP(S) source references.
  Cross-validation rejects unknown/duplicate IDs, inconsistent support counts,
  analysed/sample/source mismatches, contradictory targets/budgets, unsupported
  skills, and unsupported salary recommendations. Count-based confidence caps:
  High >=50, Medium >=10, Low below10, with downgrades permitted. Salary bands
  require a group's q1–q3 from at least five comparable observations.
  All 287 tests, API typecheck, and build pass, including sparse, empty, and
  explicitly comparable-pay brief contracts. No live calls or graph/API changes.
  This is the schema slice only; generation and JSON/Markdown output remain
  next, consistent with the user's incremental coding/learning pattern.
