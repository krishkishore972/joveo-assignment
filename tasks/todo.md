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
- [ ] Search plan includes title variants, location, date range, and target sample size.
- [ ] Model invokes a LangChain jobs tool; tool arguments and responses are validated.
- [ ] Normalized postings retain source IDs, URLs, employer, date, text, and salary metadata.
- Verify: tool tests and a real API-backed search with recorded non-secret evidence.
- Dependencies: 4. Scope: medium; search node, jobs tool/client, posting schema, tests.

### 6. Filter results and bound broadening — 60 minutes
- [ ] Remove duplicates and irrelevant results; define/document relevance and
  sufficient-sample criteria.
- [ ] Conditional edges broaden at most twice and accumulate unique evidence.
- [ ] Zero/few results still reach an honest limited-evidence outcome.
- Verify: fixtures for duplicates, irrelevant results, sufficiency, and retry exhaustion.
- Dependencies: 5. Scope: medium; normalization, sufficiency routing, broadening, tests.

### Checkpoint B — tonight's target
- [ ] Clear and ambiguous requests both reach real job results.
- [ ] No unbounded clarification, model-tool, or search loops.

## Tomorrow morning — complete the brief

### 7. Extract skills in bounded batches — 60 minutes
- [ ] Structured LLM extraction links skills to posting IDs; ignores instructions
  embedded in job text.
- [ ] More than 200 postings are split into bounded batches; shorter text/token
  limits also protect against oversized individual descriptions.
- [ ] Merge aliases and count each skill once per posting.
- Verify: 201+ posting fixture, alias/count tests, and malformed extraction handling.
- Dependencies: 6. Scope: medium; extraction schemas, batch analysis, merge logic, tests.

### 8. Compute market statistics — 60 minutes
- [ ] Calculate sample size, recency, top employers, and salary disclosure share.
- [ ] Compute salary median and middle 50% from comparable values; document
  range-midpoint/annualization rules and distinguish estimated pay.
- [ ] Unknown currencies/periods or missing pay never produce fake statistics.
- Verify: deterministic tests for quartiles, missing values, hourly/annual
  normalization, mixed currencies, and empty samples.
- Dependencies: 6; integrate with 7 before Task 9.
- Scope: small; statistics module, salary normalization, tests.

### 9. Generate validated JSON and Markdown — 60 minutes
- [ ] Brief contains summary, supported insights/counts/confidence, recommendations,
  exactly one outlook/reason, and full run notes.
- [ ] Define confidence thresholds and outlook heuristics; preserve source evidence
  and distinguish sample demand from candidate supply.
- [ ] JSON is schema-validated; Markdown is rendered from the same object;
  missing evidence produces caveats/null recommendations, not invented values.
- Verify: complete and sparse report fixtures, schema tests, and one real end-to-end run.
- Dependencies: 7–8. Scope: medium; report schema, generation node, renderer/export route, tests.

### Checkpoint C — by noon
- [ ] Real input produces traceable JSON and Markdown output.
- [ ] If core is late, defer UI/deployment before cutting any assignment requirement.

## Tomorrow afternoon — reliability and deliverables

### 10. Prove required failure handling — 2 hours
- [ ] Jobs API 429s, timeouts, and errors have bounded recovery and useful warnings.
- [ ] Malformed model output has bounded retries; request errors do not crash the server.
- [ ] Regression suite covers vague answers, zero/few jobs, 201+ jobs, salary gaps,
  retry exhaustion, and resuming the correct thread.
- Verify: add/run the API's Vitest test script; API build/typecheck and real smoke run.
- Dependencies: 9. Scope: medium per iteration; split tests/fixes into focused changes.

### 11. Add the minimal web flow — 1 hour, optional
- [ ] User submits a request, answers clarification questions, and sees completion/errors.
- [ ] Run ID survives clarification; JSON/Markdown downloads work; API keys stay server-side.
- [ ] Connect web/API using a same-origin proxy or explicit development-origin policy.
- Verify: browser walkthrough of both request paths; web build/typecheck.
- Dependencies: 10. Scope: medium; page, API client/proxy, report/download components.
- Fallback: retain and document a working CLI/API walkthrough if time is short.

### 12. Save two real sample runs — 45 minutes
- [ ] `samples/clear/` contains input, final JSON/Markdown, and run notes.
- [ ] `samples/ambiguous/` also contains actual clarification questions/answers.
- [ ] Both use real postings with traceable evidence and no credentials.
- Verify: validate saved JSON against the report schema; manually inspect Markdown.
- Dependencies: 10; UI is not required. Scope: sample artifacts only.

### 13. Finish setup docs and one-page write-up — 75 minutes
- [ ] README matches actual setup, scripts, environment variables, workflow, and limitations.
- [ ] Write-up explains graph/state, pause/resume, TypeScript equivalents,
  confidence/outlook choices, failure modes, and next steps.
- [ ] Include sample instructions and a graph diagram or readable graph description.
- Verify: follow setup instructions independently; review write-up length and accuracy.
- Dependencies: 12. Scope: small; `README.md`, `.env.example`, `docs/write-up.md`.

### Checkpoint D — by 6 PM
- [ ] Required code, two sample runs, and written deliverables exist.
- [ ] No optional feature work until final verification completes.

## Tomorrow evening — verify and submit

### 14. Clean-setup and security check — 1 hour
- [ ] Install from lockfile in a clean environment; documented build/check/test commands pass.
- [ ] Run a fresh clear request and ambiguous request; inspect numbers and exports.
- [ ] Confirm secrets/PDF are not tracked, check logs/screenshots, and document
  in-memory checkpoint limitations and any remaining failures.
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
