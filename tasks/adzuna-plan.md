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

Eight authenticated attempts have been made. The seventh verification script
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

Budget conservatively as 17 calls remaining. Confirm on the dashboard before
the next live run. Do not repeat isolated parameter probes; use fixtures.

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
- If evidence remains insufficient, broaden at most twice, with one page per
  broadened query. Maximum four HTTP attempts per run, including any error retry.
- Stop when sufficient, exhausted, or budget-limited; disclose the actual sample
  and any unmet target in the brief.
- Treat errors/timeouts as potentially consuming calls. Do not repeatedly retry
  invalid parameters, authentication failures, or exhausted trial access.
- Stop on quota/rate-limit responses and explain the limitation. Transport errors
  may use a bounded retry only within the same four-attempt budget.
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
