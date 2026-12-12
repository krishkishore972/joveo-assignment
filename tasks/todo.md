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
