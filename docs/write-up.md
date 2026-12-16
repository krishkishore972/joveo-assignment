# Talent Market Scout — design note

Talent Market Scout turns a hiring request into an evidence-backed JSON brief and
Markdown report. It uses TypeScript, LangGraph, LangChain, Groq, Zod, Express and
Adzuna. TypeScript fits the shared web/API stack; Zod provides the runtime schemas
and structured-output contracts corresponding to the assessment's Pydantic models.

## Architecture and state

The typed `StateGraph` follows this flow: assess clarity → plan → fetch with a
model-bound LangChain jobs tool → normalize/deduplicate → filter relevance →
check sufficiency → analyse skills and statistics → generate the brief.
Conditional edges route unclear requests to clarification and insufficient
evidence to pagination or broadening. At most four server-controlled jobs calls
and two title-variant broadenings are allowed; pagination shares that call budget.
Exhaustion produces a `limited_evidence` brief, not invented evidence.

`ScoutState` holds the request, clarification history, search plan and progress,
postings, relevance decisions, skill evidence, statistics and validated brief.
Models judge clarity, relevance, skills and narrative; TypeScript computes counts,
deduplication, aliases, salary statistics and confidence ceilings. Posting-scoped
excerpt IDs make model evidence traceable to source text rather than generated
quotations.

## Human-in-the-loop and web UI

An ambiguous request triggers one to three questions through `interrupt()`.
`MemorySaver` preserves the thread; the resume endpoint uses
`Command({ resume: answer })`, records the answer and reassesses clarity.
After two unresolved rounds, the run ends as `needs_information`.

The Next.js UI submits requests, displays clarification questions, resumes the same
thread, shows elapsed time and errors, renders the brief and downloads JSON or
Markdown. Browser requests call Express directly using a configured CORS allowlist.
Currently, both intake validation layers require role and location: missing fields
are rejected before clarification, while populated but ambiguous fields reach the
agent. Supporting partial requests is the next correction.

## Reliability and limitations

- Analysis uses bounded batches, including for more than 200 postings. Invalid
  relevance/skill output receives at most two targeted corrections.
- Jobs API failures return sanitized `502 search_failed` responses. Temporary Groq
  token-rate limits retry twice, with waits capped at 60 seconds; daily quota
  exhaustion is not retried.
- Salaries require explicit currency and period; predicted or unknown-source pay
  is excluded, with no currency conversion. Recommendations need five fully
  bounded comparable adverts; otherwise the salary band is null.
- Confidence ceilings are High at 50 supporting postings, Medium at 10, otherwise
  Low; skill confidence is capped at Medium. These are heuristics, not statistical
  guarantees. Outlook measures demand signals, not candidate supply.
- Adzuna descriptions are snippets; skills use only the first 1,000 characters,
  capped at eight per advert. Model judgments can still misclassify relevance.
  Server restarts lose checkpoints; refreshing the UI clears its current result.

## Verification and next steps

There are **333 API tests**; typecheck, lint and build pass. Two real one-call
Adzuna samples are saved: Data Analyst/Bangalore retrieved 50 postings, with 13
relevant; Engineer/Texas asked two questions, resumed as Software Engineer and
found 24 relevant out of 50. Both produced validated JSON/Markdown briefs with
limited evidence. Both UI paths were browser-tested using saved samples, not
additional live calls.

Next: allow incomplete intake to reach clarification, persist checkpoints, and
evaluate relevance/skill accuracy against a small labelled dataset.
