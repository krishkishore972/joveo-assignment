# Web app

The Talent Market Scout web interface. It collects a role and location, drives the
API through clarification, waits for the search, and renders the returned brief.

## Run locally

Start the API first (from the repository root):

```sh
cp apps/api/.env.example apps/api/.env   # add Groq and Adzuna credentials
pnpm --filter api dev                    # http://localhost:4000
```

Then start this app:

```sh
pnpm --filter web dev                    # http://localhost:3000
```

`NEXT_PUBLIC_API_URL` sets the API base URL and defaults to
`http://localhost:4000`. The value is compiled into the browser bundle, so never
put a secret in it. See `.env.example`.

## API contract

The app uses two endpoints:

- `POST /requests` with a hiring request; `201` returns either the completed run
  or `awaiting_clarification` with `questions`.
- `POST /requests/:threadId/resume` with `{ answer }`; `200` returns the finished
  run or a second clarification round.

`search_failed` arrives as HTTP 502 with a run payload and a sanitized
`searchError`. Validation failures return HTTP 400 with `issues`; unknown or
non-paused threads return 404/409. The client maps these to user-facing messages in
`lib/api.ts`.

## Notes

- The API must allow this origin through `WEB_ORIGIN` (CORS). Browser requests are
  preflighted because they send JSON.
- A run takes 2–5 minutes and holds the request open; the UI shows an elapsed
  timer and keeps the tab open. There is no polling or background queue.
- Paused runs live in the API's memory. If the API restarts, the UI reports the
  thread as missing and asks for a new search.
- Results live only in component state, so a page refresh clears the current brief.
