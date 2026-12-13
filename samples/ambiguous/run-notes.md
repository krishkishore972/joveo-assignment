# Sample run: ambiguous

A generic engineering role and a broad state location, which should trigger clarification.

- Run at: 2026-12-13T10:23:26.366Z
- Request: `{"role":"Engineer","location":"Texas"}`
- Clarification: answered with `Software Engineer focused on backend services, statewide Texas; full-time onsite roles are fine.`
- HTTP status: 201
- Status: limited_evidence
- Postings retrieved/analysed/excluded: 50 / 24 / 26
- Search calls used: ? (budget 1)
- Broadening attempts: ?
- Groq HTTP attempts: 37 (cap 48), successful: 19
- Groq cap reached: false
- Adzuna HTTP calls: 1 (cap 1)
- Elapsed: 298s
- Graph errors: 0

## Evidence

`state.json` holds the redacted graph state: postings, relevance decisions with reasons,
skill evidence, market statistics, and the plan. `brief.json` is the validated brief and
`brief.md` is the rendered report. Source URLs are retained with tracking values removed
and are the job adverts' public links.

## Limitations

The sample reflects one Adzuna page for the query above. It is not the full market,
descriptions are snippets, and salary statistics only use postings with an explicit
currency and pay period.
