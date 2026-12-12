# Talent Market Scout — implementation plan

## Deadline and working agreement

- Deadline assumption: **end of tomorrow, December 13, 2026, at midnight**
  (00:00 December 14), in the user's local timezone. Confirm if a different
  midnight was intended.
- Target submission readiness: **10 PM tomorrow**; reserve the last two hours
  for blockers, not new features.
- Follow the ordered checklist in [todo.md](./todo.md). Start each work session
  by reading it; record verification before checking a task off.
- This is a timeboxed target, not a guarantee. If tonight's work runs over,
  reduce optional scope before weakening required functionality.
- No automatic commits, publishing, deployment, or paid service provisioning.
  Ask for authorization when those actions are needed.

## Goal and scope

Build a TypeScript-only LangGraph/LangChain agent that clarifies a hiring request,
fetches real job postings, analyses the evidence, and exports a structured market
brief as JSON and Markdown. Deliver a public repository, two real sample runs,
a one-page write-up, and a 2–3 minute walkthrough.

The assignment PDF is the source specification; keep it out of the public repo.

## Current state

- Turborepo and pnpm workspace exist.
- `apps/web`: Next.js starter with shared UI/configuration packages.
- `apps/api`: Express 5 server source with `/health`, TypeScript configuration,
  development/build/typecheck scripts, and package-level Turbo configuration.
- API source exists, but runtime and build verification have not been performed
  as part of this planning task.
- Agent dependencies, provider integration, workflow, and sample outputs remain
  to be built. Recheck the repository before starting each task.

## Architecture decisions

- Keep the agent in `apps/api/src/agent/`; do not introduce extra workspace
  packages until a real sharing need appears.
- Express owns graph execution, credentials, checkpointing, and exports.
  Next.js owns request entry, clarification answers, and report display.
- Use LangGraph JS `StateGraph`, typed state, conditional edges, `interrupt()`,
  `Command` resume, and a checkpointer keyed by a stable thread ID.
- Expose the jobs API using LangChain JS `tool()` and bind it to the model.
  The model chooses search arguments; validate and bound tool execution.
- Use Zod structured output as the TypeScript equivalent of Pydantic.
  Explain the language-specific equivalents in the write-up; confirm assessor
  acceptance if practical.
- Use TypeScript for statistics, deduplication, and counts. The LLM extracts
  structured skills and interprets evidence, rather than inventing arithmetic.
- Keep source posting IDs/URLs and contributing counts so findings are traceable.
- Start with an in-memory checkpointer, explicitly documenting that restarting
  the server loses runs. Restart persistence is not a minimum requirement.
- The confidential PDF must not be included in a graph scan, samples, or exports.

## Workflow

```text
Intake → assess clarity
  unclear → targeted questions → interrupt → resume → revalidate
  clear → plan search → model tool calls → filter and deduplicate
    insufficient + retries left → broaden → model tool calls
    sufficient or two broadening retries used → analyse batches
      → merge evidence and compute statistics → validated brief → JSON + Markdown
```

Bound clarification attempts and tool calls as well as search broadening. If
essential details remain unresolved, return a clear needs-information response
instead of fabricating a completed brief.

## Schedule

| Window | Tasks | Exit condition |
| --- | --- | --- |
| Tonight: first 1 hour | 1–2 | Server verified; real jobs and LLM calls work |
| Tonight: next 2 hours | 3–4 | Clear/ambiguous routing and resume work |
| Tonight: next 2 hours | 5–6 | Real tool-driven search and bounded broadening work |
| Tomorrow 9 AM–noon | 7–9 | Evidence-backed JSON and Markdown brief |
| Tomorrow noon–1 PM | Buffer/break | Resolve core integration blockers |
| Tomorrow 1–3 PM | 10 | Required edge cases pass |
| Tomorrow 3–4 PM | 11 | Minimal UI, only if core is ready |
| Tomorrow 4–6 PM | 12–13 | Two real samples, README, and write-up |
| Tomorrow 6–7 PM | 14 | Clean setup and final verification |
| Tomorrow 7–8 PM | 15 | Walkthrough recorded |
| Tomorrow 8–10 PM | 16 | Authorized publication and links checked |
| Tomorrow 10 PM–midnight | Buffer | Blocker fixes and submission only |

If the starting time makes these windows impossible, re-estimate openly; do not
quietly claim the original schedule still holds.

## Risks and mitigations

Adzuna's pending-activation account has a 25-test-call allowance. Follow the
verified access contract and call budget in [adzuna-plan.md](./adzuna-plan.md)
before making authenticated requests. No live Adzuna calls have been made as
part of that documentation review.

| Risk | Mitigation |
| --- | --- |
| Jobs API access/coverage | Verify first; switch to another permitted public jobs API early if necessary |
| Model lacks tool/structured-output support | Verify both capabilities before building around the provider |
| Missing/inconsistent salaries | Report disclosure rate; normalize known periods with stated assumptions; omit unsupported statistics |
| Too few or zero postings | At most two broadenings; return limited-evidence output without invented recommendations |
| Misleading market-size claims | Label retrieved sample counts; do not claim they represent all open jobs |
| Hiring outlook overclaims talent supply | Use transparent demand-based heuristics and mark uncertainty |
| API/model failures | Bounded retries, timeouts, user-facing warnings, and output validation |
| Oversized inputs | Batch by posting count and text/token budget; sanitize untrusted posting text |
| Deadline slips | Cut deployment, polish, extra approval pause, parallel batches, and memory first |

## Deferred extras

No authentication system, custom dashboard, long-term preference memory,
multi-provider fallback, autonomous multi-agent system, or parallel `Send`
analysis in the initial submission. Deployment is optional and only attempted
after required deliverables work.

## Decisions needed before Task 2

1. Available LLM provider/key and acceptable API spend.
2. Available jobs API credentials and supported sample locations.
3. Whether the deadline assumption above matches the user's intent.

Never put credential values in this plan, source control, or screenshots.
