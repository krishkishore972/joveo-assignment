# Talent Market Scout

A TypeScript-only hiring-market research agent for the Joveo technical assessment.
The goal is to turn a role and location into an evidence-backed brief using real
job postings: employer demand, advertised pay, requested skills, and hiring
recommendations.

## Current status

The Turborepo scaffold is initialized. It contains a Next.js starter application
and shared UI, linting, and TypeScript configuration packages.

**The agent, jobs API integration, clarification flow, and report generation are
not implemented yet.** The workflow and checklist below describe planned work,
not currently available features.

## Repository structure

```text
.
├── apps/
│   └── web/                      # Next.js application (workspace: web)
│       ├── app/                  # App Router pages, layout, and styles
│       ├── public/               # Static assets
│       ├── next.config.js
│       └── package.json
├── packages/
│   ├── ui/                       # Shared React components (@repo/ui)
│   │   └── src/                  # Button, card, and code components
│   ├── eslint-config/            # Shared ESLint rules (@repo/eslint-config)
│   └── typescript-config/        # Base, Next.js, and React library TS configs
├── AGENTS.md                     # Repository instructions for coding agents
├── package.json                  # Root scripts and tool versions
├── pnpm-lock.yaml                # Dependency lockfile
├── pnpm-workspace.yaml           # Registers apps/* and packages/*
├── turbo.json                    # Task dependencies and caching configuration
└── README.md
```

## Technology

### Installed

- Node.js **24 or newer**
- pnpm **11.25.0**, as pinned in `package.json`
- Turborepo **2.11.x**
- Next.js **16**, React **19**, and TypeScript **7**
- ESLint and Prettier

### Planned agent dependencies

- **LangGraph JS:** typed state, conditional routing, checkpointing, and human
  pause/resume.
- **LangChain JS:** LLM integration and a model-bound jobs-search tool.
- **Zod:** runtime validation and structured output schemas.
- **Public jobs API:** Adzuna is the initial candidate; verify credentials and
  location coverage before integration.
- **Vitest:** repeatable unit and workflow tests.

The implementation will use TypeScript equivalents of the assessment's Python
examples: LangChain's `tool()` instead of `@tool`, and Zod schemas instead of
Pydantic. These choices should be explained in the final write-up.

## Getting started

Run commands from the repository root.

1. Install Node.js 24+ and pnpm 11.25.0.
2. Install dependencies:

   ```sh
   pnpm install
   ```

3. Start development:

   ```sh
   pnpm dev
   ```

4. Open [http://localhost:3000](http://localhost:3000).

This currently starts the Next.js starter, not the talent agent. No LLM or jobs
API credentials are needed for the scaffold.

### Available commands

| Command                   | Purpose                                                          |
| ------------------------- | ---------------------------------------------------------------- |
| `pnpm dev`                | Start workspace development tasks                                |
| `pnpm build`              | Build apps and packages with configured build scripts            |
| `pnpm lint`               | Run workspace lint checks                                        |
| `pnpm check-types`        | Generate Next.js types and run workspace TypeScript checks       |
| `pnpm format`             | Format TypeScript, TSX, and Markdown files across the repository |
| `pnpm --filter web dev`   | Start only the web application on port 3000                      |
| `pnpm --filter web build` | Build only the web application                                   |
| `pnpm --filter web start` | Serve the built web application; build it first                  |

There is no test script yet.

## Planned workflow

```text
Hiring request
  → Check whether role and location are clear
      → If ambiguous: ask 1–3 questions, interrupt, and resume on the same thread
  → Create a search plan
  → Let the model call the jobs API tool
  → Filter irrelevant postings and remove duplicates
  → Check whether enough relevant postings were found
      → If not: broaden and fetch again, at most twice
  → Analyse postings in batches
  → Merge evidence and calculate statistics
  → Generate a validated brief
  → Export JSON and Markdown
```

Keep model calls and API credentials server-side. Preserve the thread identifier
across clarification requests so a paused graph resumes correctly.

Use TypeScript code for counts, percentages, and salary statistics. Use the LLM
for clarification, search decisions, skill extraction, and evidence-grounded
writing.

### Expected report

- **Summary:** 2–3 sentences describing the role and location.
- **Demand:** relevant posting counts, recency, and top hiring employers.
- **Compensation:** median, middle 50% range, and salary disclosure rate, using a
  consistent currency and pay period.
- **Skills:** normalized skill names, counted once per posting.
- **Insights:** confidence tags and supporting posting counts.
- **Recommendations:** suggested title, salary band, and skills to emphasize.
- **Hiring outlook:** Favourable, Competitive, or Hard to fill, with a reason.
- **Run notes:** clarification questions and answers, assumptions, evidence, and
  limitations.

Posting counts describe the retrieved sample, not necessarily the entire market.
Job ads also do not directly measure candidate supply. Missing evidence must be
disclosed rather than replaced with invented numbers.

## Implementation checklist

- [x] Initialize the TypeScript Turborepo and Next.js app.
- [ ] Define typed graph state and Zod schemas.
- [ ] Implement clarification with `interrupt()` and `Command` resume.
- [ ] Add checkpointing and stable thread IDs.
- [ ] Implement conditional clarification and search-retry routing.
- [ ] Bind a real jobs-search tool to the model.
- [ ] Add relevance filtering, deduplication, and bounded search broadening.
- [ ] Add batched analysis, including support for more than 200 postings.
- [ ] Normalize salaries and skill aliases; calculate traceable statistics.
- [ ] Generate validated JSON and readable Markdown briefs.
- [ ] Handle vague answers, sparse results, missing salaries, and API failures.
- [ ] Add tests and a minimal UI for clarification and report downloads.
- [ ] Add `.env.example` without secrets.
- [ ] Save two real sample runs in `samples/`: clear and ambiguous requests.
- [ ] Add the one-page architecture and limitations write-up.
- [ ] Record the 2–3 minute walkthrough.

## Secrets and submission safety

- Never commit API keys or credentials. Use ignored local environment files.
- Add documented environment variable names when providers are selected.
- Keep credentials out of browser code, logs, and exported samples.
- **Do not commit the confidential assessment PDF.** It is currently a local,
  untracked file and is not excluded by the existing `.gitignore`; avoid
  indiscriminate staging.
- The final submission needs a public repository, setup instructions, two sample
  runs with JSON and Markdown output, a one-page write-up, and a demo walkthrough.

## Known limitations

This repository is currently a scaffold: no market research can be performed yet.
Provider configuration, automated tests, sample runs, and deployment instructions
will be documented as they are implemented.
