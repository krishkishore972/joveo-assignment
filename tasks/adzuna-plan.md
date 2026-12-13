# Adzuna integration — 25-call evaluation plan

## Guardrails

- The dashboard reports pending activation with 25 test calls. Treat this as a
  total trial allowance, not a daily allowance, unless Adzuna confirms otherwise.
- No authenticated Adzuna calls were made while researching this plan.
- Check the dashboard's actual remaining balance before the first live call.
- Read credentials server-side only. Never log full request URLs: Adzuna places
  credentials in query parameters.
- No paid-plan changes, new accounts to bypass limits, scraping, or production
  infrastructure. Use fixtures for routine development and required edge cases.

## Verified access contract

Official sources:
- https://developer.adzuna.com/overview
- https://developer.adzuna.com/docs/search
- https://developer.adzuna.com/swagger/spec/test2.json
- https://developer.adzuna.com/docs/terms_of_service

```text
GET https://api.adzuna.com/v1/api/jobs/{country}/search/{page}
Accept: application/json

app_id=<server-side application ID>
app_key=<server-side access key>
what=Data Analyst
where=Bangalore
max_days_old=30
results_per_page=50
sort_by=date
sort_dir=down
```

- Country and page are path parameters; page starts at 1.
- `in` (India) and `us` (USA) are supported, along with the other country codes
  in the official OpenAPI specification.
- Add an explicit supported country code to the plan/tool contract. Do not send
  every request to a hardcoded country or silently guess ambiguous geography.
- `results_per_page=50` is our proposed first request size, not a verified
  provider maximum. The published specification gives a minimum but no maximum.
  Check acceptance in the first useful live search rather than wasting a probe.
- `where` represents a geographic centre and `distance` defaults to 5 km.
  Record that provider behavior; broader city/state scope needs deliberate
  parameters, not the assumption that a city name covers its whole metro area.
- `what_or` means OR between keywords, not necessarily between complete title
  phrases. Do not blindly concatenate all title variants into it.

## Small implementation steps

1. Validate server-side Adzuna configuration. Use the user's existing variable
   names: `ADZUNA_API_ID` and `ADZUNA_API_KEY`, without displaying their values.
2. Define tool arguments and a tolerant response schema from the official spec.
   Retain posting ID, title, description, location, employer, creation date,
   redirect URL, salary bounds, and predicted-pay flag.
3. Implement one search-page request using native fetch, URLSearchParams,
   timeout handling, and redacted errors. No automatic live calls on startup.
4. Verify URL/parameter construction, missing data, errors, deduplication, and
   201+ posting batching with simulated responses, spending zero Adzuna calls.
5. With user approval, make one useful first search and retain a credential-free
   response fixture locally for subsequent tests. Check the returned fields and
   dashboard balance; do not print the credential-bearing URL.
6. Wrap search as a LangChain `tool()` and bind it to Groq. The model chooses
   permitted search arguments; application code enforces the call budget.
7. Integrate fetching, relevance filtering, deduplication, and conditional
   broadening into the graph. At most two broader searches, never a per-title
   fan-out that multiplies the budget.

## Request budget

### Live call ledger

| Attempt | Search | Outcome |
| --- | --- | --- |
| 1 | India; Data Analyst; Bangalore; page 1; 50 results; last 30 days; date descending | HTTP 400; no retry; no result fixture saved |
| 2 | Direct curl; India; Data Analyst; Bangalore; page 1; 5 results; last 30 days | HTTP 200; credentials valid; `count` 212; 5 postings returned |
| 3 | Client; same as #1 after activation | HTTP 400; still `sort_dir` present |
| 4 | Direct curl isolating `sort_by=date&sort_dir=down`; 5 results | HTTP 400; `BODY_NOT_JSON` |
| 5 | Direct curl `sort_by=date` only; 5 results | HTTP 200; newest-first; `count` 212 |
| 6 | Approved client run; 50 results; `sort_by=date` only | HTTP 200; fixture saved; 50 unique postings, 4 with salary bounds |
| 7 | Full POST /requests flow; Data Analyst, Bangalore; at most one search | One Adzuna attempt; verification script failed before summary/fixture retention; no retry |
| 8 | Reusable verification script; full POST /requests flow; Data Analyst, Bangalore | HTTP 201; search_completed; one Adzuna attempt; 212 matches; 50 postings; redacted fixture saved |
| 9 | Approved two-call pagination test; full POST /requests flow | Page 1 returned 50 postings; graph then returned HTTP 500 before page 2; raw page saved; cause not captured |
| 10 | Remaining approved call; actual fetchNextPage node with #9's page-1 input | Page 2 returned 50; same query/filters; merge retained 100 unique IDs; redacted two-page fixture saved |
| 11 | Approved post-fix full-flow test; page 1 | 50 postings fetched and classified; 11 relevant, 39 excluded checkpointed |
| 12 | Same approved test; page 2 | 50 fetched; 100 unique accumulated; filterPostings rejected incomplete/duplicate/invented batch coverage; HTTP 500 with captured diagnostics |
| 13 | Fresh post-recovery full graph; page 1 | 50 real postings returned |
| 14 | Same fresh run; page 2 | 50 returned; 100 unique postings completely classified; page 3 blocked by approved two-call verifier cap (not sent) |
| 15 | Approved complete pipeline; Data Analyst, Bangalore; one-call budget | HTTP 201 limited_evidence; 50 retrieved, 14 relevant/36 excluded; skills/statistics/brief completed; JSON/Markdown agree; no graph errors or blocked requests |
| 16 | Sample run 1 (clear); Data Analyst, Bangalore; one-call budget | 50 retrieved, 15 relevant; run ended in skills at the 16-attempt Groq cap; no brief |
| 17 | Sample run 2 resume; Software Engineer, statewide Texas; one-call budget | 50 retrieved, 22 relevant; run ended in skills at the 16-attempt Groq cap; no brief |
| 18 | Sample rerun, clear request; one-call budget, 32-attempt Groq cap | 50 retrieved; failed in relevance when Groq's daily token limit was reached; no brief |
| 19 | Sample rerun, ambiguous resume; one-call budget, 32-attempt Groq cap | 50 retrieved; failed in relevance on the daily token limit; no brief |
| 20 | New Groq key; sample reruns, clear and ambiguous resumes | 1 Adzuna call (clear); both failed on Groq TPD. New key belonged to the same organization |
| 21 | Different-organization key; sample run 1 (clear); one-call budget | HTTP 201 limited_evidence; 50 retrieved, 13 relevant; complete brief; 22 Groq attempts |
| 22 | Sample run 2 (ambiguous resume); one-call budget | 50 retrieved, 24 relevant; failed at the 32-attempt Groq cap on the final brief call |
| 23 | Mistaken repeat of the clear case while testing an `--only` flag | 1 call spent; output discarded because sample files already existed |
| 24 | Sample run 2 rerun (ambiguous resume); 48-attempt cap | HTTP 201 limited_evidence; 50 retrieved, 24 relevant; complete brief; 37 attempts |

Twenty-four authenticated HTTP attempts have been made. The seventh verification script
did not retain the final result, so a complete end-to-end pass is not confirmed.
An offline check found the application ID in source URLs' utm_source attribution,
which would trigger that script's credential guard. No additional live request
was made to investigate.

Root cause of the original 400: Adzuna rejects `sort_dir` on this
endpoint even though its published schema lists it. The client now sends
`sort_by=date` alone, which is newest-first. The account was also pending
activation before the first 200, so both factors may have contributed.

The approved client run (#6) saved a fixture at `.local/adzuna/` (git-ignored).
It contains no Adzuna access key or Groq key, but the previous credential-free
claim needs correction: source URLs contain the application ID as utm_source.
It returned 50 unique postings; only 4 carried salary bounds.

Attempt #8 verified the full live request flow and saved
`.local/adzuna/graph-data-analyst-bangalore-1797072173957.json`.
An offline check confirmed all configured credential values are absent.
The page contains 50 unique posting IDs, 4 postings with salary bounds, and
0 flagged predicted salaries. The initial search flow is now verified; this
does not verify clarification/resume live or the as-yet unimplemented analysis.

The latest pagination check spent exactly two calls, as approved. The actual
next-page node and normalization/merge passed with 50 + 50 = 100 unique postings.
Fixture: `.local/adzuna/pagination-two-pages-1797079080882.json`.
However, the full graph failed after page 1 with a generic HTTP 500; its
underlying error was not retained. This is not a full end-to-end pagination pass.
Capture sanitized graph diagnostics and investigate before another live run.

Diagnostic follow-up used the saved page and Groq only (zero Adzuna calls).
Posting validation and normalization passed; relevance replay failed with Groq
HTTP 429: TPM limit 8000, used 4506, requested 3727, retry hint 1.7475 seconds.
Installed @langchain/core's AsyncCaller checks /billing/i before retry-after
hints, so the billing URL appended to this temporary-limit message causes
RateLimitQuotaExhaustedError/stop/quota_message rather than a retry.
This was reproduced with simulated transport through the API, retaining the
filterPostings checkpoint and search count. It explains the reproduced failure,
but cannot establish the original unsaved exception's identity. Retry-policy
correction is now implemented at model invocation boundaries: at most two
retries for temporary TPM 429s with usable hints of at most 60 seconds.
Automatic SDK/LangChain retries are disabled; jobs requests are not repeated.
Relevance decisions are reused across pages. These fixes have simulated
verification only, not a new live run. Diagnostic evidence:
`.local/adzuna/relevance-diagnostic-1797079319217.json`.

Latest post-fix live test used exactly two calls, no blocked third request.
The full graph now fetched both pages and merged 100 unique postings correctly.
It then stopped at filterPostings because decisions did not cover every batch ID
exactly once. The model's rejected decision IDs were not retained, so missing vs
duplicate vs unknown IDs cannot yet be distinguished. Earlier 50 decisions
(11 relevant, 39 excluded) remain checkpointed; another 50 are pending.
No terminal TPM failure was reported, but retry events were not instrumented,
so this run does not establish whether a retry occurred.
Credential-redacted evidence verified offline:
`.local/adzuna/graph-data-analyst-bangalore-1797080025159.json`.
Do not spend more Adzuna calls to diagnose model-output coverage; use these pages.

Follow-up: added rejected-response retention and per-batch bounded correction.
A Groq-only replay of the saved 50 pending postings completed all 100 decisions
(19 relevant, 81 excluded), preserving all earlier decisions exactly. No rejection
occurred on replay, so the old missing/duplicate/unknown subtype cannot be
reconstructed. Simulated checks cover each subtype and correction exhaustion.
Replay evidence: `.local/adzuna/relevance-replay-1797080439259.json`;
offline checks confirm complete unique coverage and configured credentials absent.
Zero additional Adzuna calls.

Latest fresh full-graph run after recovery fixes fetched and processed both
approved pages successfully: 100 unique IDs, each decided exactly once
(21 relevant, 79 excluded), with no uncaught graph/model errors. It requested
page 3 because 21 remained below the plan target of 100. The verifier blocked
that request, so the API returned 502/search_failed with NETWORK_ERROR.
This was an artificial verifier-cap stop, not an observed upstream failure,
and is not a completed four-attempt graph run.
Actual HTTP calls: 2; blocked requests: 1. Graph searchAttempts records 3 client
invocations including the blocked transport; do not count that third invocation
against the provider balance. Credential-redacted evidence checked offline:
`.local/adzuna/graph-data-analyst-bangalore-1797082247893.json`.

Budget conservatively as 1 call remaining after attempt #24. Confirm on the dashboard before
the next live run. Do not repeat isolated parameter probes; use fixtures.
The two scheduled sample reruns need one call each.

Graph-aware budgeting is now implemented: the verifier passes its approved
1–4 call allowance into graph state on intake, including through clarification
resume. The graph stops with `limited_evidence`/call_budget_reached before a
disallowed request; it no longer relies on a transport error to stop.
Broadened searches choose unused approved title variants (case-insensitive
deduplication), preserve geography and filters, and reset page to 1. At most two
broadenings share the total call budget. If no variants remain, stop with
searches_exhausted rather than retrying the same query.
Verification used simulated providers and saved real postings only; no new
Adzuna calls were made. Offline HTTP/graph clear and clarification/resume replay:
`.local/verification/search-milestone-1797087897527.json`.

### Complete live pipeline — attempt #15

On December 13, the user approved a budgeted complete-pipeline run. The verifier
ran with `--live --max-calls=1`. Exactly one authenticated request returned 50
unique postings (provider match count 200). Fourteen were classified relevant
across fourteen named employers; thirty-six were excluded. The graph stopped
normally at call_budget_reached and completed skill extraction, statistics,
structured summary generation, and both output formats. HTTP 201 limited_evidence;
no graph errors, pending nodes, or blocked attempts.

All fourteen relevant postings have extraction records. One disclosed salary lacks
verified currency/period, so there is no comparable pay group or recommended band.
The brief schema passed offline revalidation, the API Markdown exactly matches
rendering its JSON brief, and checkpoint/API brief objects agree.

Saved locally (git-ignored):
- `.local/adzuna/graph-data-analyst-bangalore-1797146295072.json`
- `.local/adzuna/data-analyst-bangalore-1797146295072.brief.json`
- `.local/adzuna/data-analyst-bangalore-1797146295072.brief.md`

All three files were checked for configured credentials, including encoded values;
none were present. Source URLs contain redaction placeholders and are not final
submission links. No automatic rerun was made.

Quality review is not a full sign-off: some adjacent analyst roles were treated
inconsistently (e.g. AML/KYC reporting retained while clinical/product analysts
were excluded), and extraction omitted some explicitly visible skill terms.
Use the saved postings to review these issues before spending another jobs call.

Assuming all 25 calls remain:

| Purpose | Maximum calls |
| --- | ---: |
| First useful credentials/response verification | 1 |
| Additional live integration checks | 2 |
| Two required real sample runs | 8 |
| Recording/live interview allowance | 4 |
| Unallocated reserve | 10 |
| Total | 25 |

For each complete live run:
- Start with page 1 of the main relevant title, requesting 50 results.
- Fetch page 2 only if needed and available to approach the current target of
  100 postings. These are raw counts, before filtering/deduplication.
- If the current query is exhausted and evidence is insufficient, broaden at
  most twice to an unused approved title variant. Broad queries may paginate
  only within the same approved total of at most four HTTP attempts.
- Stop when sufficient, exhausted, or budget-limited; disclose the actual sample
  and any unmet target in the brief.
- Treat errors/timeouts as potentially consuming calls. Do not repeatedly retry
  invalid parameters, authentication failures, or exhausted trial access.
- Stop on quota/rate-limit or transport failures and explain the limitation.
  Jobs API calls are not automatically retried.
- Maintain a simple manual call ledger and use the dashboard as authority;
  no database-backed quota service or general caching system.

## Evidence and usage limitations

- `count` is the provider-reported match count; `results.length` is this page.
  Neither is the final deduplicated relevant sample count. Never add overlapping
  query counts to claim a total market size.
- Descriptions are documented as truncated to 500 characters. Skills extracted
  from snippets can undercount what full postings request; disclose this.
- Handle salary_is_predicted as either numeric/string 0 or 1 because the search
  examples and schema differ. Predicted salaries are not employer-disclosed pay.
- Salary bounds are documented in local currency; the reviewed search schema
  does not establish a pay period. Verify or explicitly document assumptions
  before annual/hourly normalization. Never silently mix currencies/periods.
- Compute employers, salary statistics, and skill counts ourselves from postings.
  Do not spend calls on histogram, history, top-companies, or salary products.
- Preserve redirect URLs and acknowledge The Adzuna API in published outputs.
- Terms restrict commercial analysis and ongoing organizational use and require
  written agreement outside permitted evaluation/use. Keep this an assessment
  evaluation, verify permission for the intended use, and do not assume that
  an API key or a paid plan grants commercial deployment rights.
