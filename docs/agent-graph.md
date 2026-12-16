# Talent Market Scout — agent graph

Use this diagram for the walkthrough. It is a manually maintained overview of
[`graph.ts`](../apps/api/src/agent/graph.ts), not generated runtime output.
Analysis nodes are grouped for readability.

```mermaid
flowchart TD
    START([Hiring request]) --> assessClarity{Is the request clear?}
    assessClarity -->|No · fewer than two rounds| clarify[Ask 1–3 questions and pause]
    clarify -->|User answers · resume same thread| assessClarity
    assessClarity -->|Still unclear after two rounds| unresolved([End: needs information])
    assessClarity -->|Yes| planSearch[Plan titles, location and date range]
    planSearch --> searchJobs[Fetch postings through model-bound tool]
    searchJobs -->|Success| normalizePostings[Normalize and remove duplicates]
    searchJobs -->|Provider error| failed([End: search failed])
    normalizePostings --> filterPostings[Check relevance to the request]
    filterPostings --> checkSufficiency{Enough relevant postings?}
    checkSufficiency -->|No · another page available within budget| fetchNextPage[Fetch next page]
    checkSufficiency -->|No · approved title available within limits| broadenSearch[Try a broader title]
    fetchNextPage -->|Success| normalizePostings
    broadenSearch -->|Success| normalizePostings
    fetchNextPage -->|Provider error| failed
    broadenSearch -->|Provider error| failed
    checkSufficiency -->|Yes · or search limits reached| analyse[Extract skills → merge skills → compute statistics]
    analyse --> generateBrief[Validate brief and render JSON / Markdown]
    generateBrief --> END([Completed brief or limited-evidence brief])
```

## Points to explain

- **Pause:** `interrupt()` waits for answers; `Command` resumes the same thread.
- **State:** request, answers, plan, postings, evidence and brief travel together.
- **Search limits:** at most four jobs calls and two title broadenings.
- **Limited evidence:** exhausted searches still produce a brief with caveats.
- **Division of work:** the model interprets; TypeScript calculates and validates.

This diagram omits unexpected internal-error exits and defensive routing paths.
Both role and location are currently required at intake; use **Engineer, Texas**
to demonstrate ambiguity rather than leaving a field empty.
