import { once } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { createApp } from "../app.js";
import { createScoutGraph } from "../agent/graph.js";
import { createModel } from "../agent/model.js";
import type { ScoutStateData } from "../agent/state.js";
import {
  RelevanceOutputError,
  type RelevanceOutputIssue,
} from "../agent/nodes/filter-postings.js";
import { SkillExtractionError } from "../agent/nodes/extract-skills.js";
import { readAdzunaConfig, readGroqConfig } from "../config.js";
import { searchAdzunaPage } from "../jobs/adzuna-client.js";
import {
  adzunaSearchInputSchema,
  adzunaSearchResponseSchema,
  type AdzunaSearchInput,
  type AdzunaSearchResponse,
} from "../jobs/adzuna-schemas.js";
import { serializeRedactedFixture } from "./redact-fixture.js";
import { readVerificationBudget } from "./verification-options.js";

const verificationResponseSchema = z.looseObject({
  status: z.string().optional(),
  threadId: z.string().optional(),
  searchResponse: adzunaSearchResponseSchema.nullish(),
});

async function verifySearch(maxCalls: number) {
  const credentials = readAdzunaConfig();
  const groq = readGroqConfig();
  const secrets = [credentials.appId, credentials.appKey, groq.apiKey];
  let attempts = 0;
  let blockedAttempts = 0;
  const pages: Array<{
    input: AdzunaSearchInput;
    response: AdzunaSearchResponse;
  }> = [];
  let stage = "start_server";
  let httpStatus: number | null = null;
  const limitedFetch: typeof fetch = async (...args) => {
    if (attempts >= maxCalls) {
      blockedAttempts += 1;
      throw new Error("Live call limit reached");
    }
    attempts += 1;
    return fetch(...args);
  };
  const search: typeof searchAdzunaPage = async (input) => {
    const parsed = adzunaSearchInputSchema.parse(input);
    const response = await searchAdzunaPage(parsed, credentials, limitedFetch);
    pages.push({ input: parsed, response });
    return response;
  };
  const graph = createScoutGraph(createModel(groq), search);
  const graphErrors: Array<{
    threadId: string;
    name: string;
    message: string;
    relevanceIssues?: readonly RelevanceOutputIssue[];
    skillIssues?: SkillExtractionError["issues"];
  }> = [];
  const server = createApp(
    graph,
    ({ threadId, error }) => {
      graphErrors.push({
        threadId,
        name: error instanceof Error ? error.name : "UnknownError",
        message:
          error instanceof Error ? error.message : "Non-Error graph failure",
        ...(error instanceof RelevanceOutputError
          ? { relevanceIssues: error.issues }
          : {}),
        ...(error instanceof SkillExtractionError
          ? { skillIssues: error.issues }
          : {}),
      });
    },
    maxCalls,
  ).listen(0, "127.0.0.1");

  try {
    if (!server.listening) await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string")
      throw new Error("Invalid address");
    const request = { role: "Data Analyst", location: "Bangalore" };
    stage = "http_request";
    const response = await fetch(`http://127.0.0.1:${address.port}/requests`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(240_000),
    });
    httpStatus = response.status;
    stage = "read_response";
    const body = verificationResponseSchema.parse(await response.json());
    stage = "read_checkpoint";
    const snapshot = body.threadId
      ? await graph.getState({ configurable: { thread_id: body.threadId } })
      : null;
    const saved: ScoutStateData | null = snapshot?.values ?? null;
    const fetchedIds = new Set(
      pages.flatMap((page) => page.response.results.map((job) => job.id)),
    );
    const storedIds = new Set<string>(
      saved?.postings?.map((job) => job.id) ?? [],
    );
    const mergedCorrectly =
      fetchedIds.size === storedIds.size &&
      [...fetchedIds].every((id) => storedIds.has(id));

    // Retain the run outcome even if fixture serialization or disk writing fails.
    console.log(
      serializeRedactedFixture(
        {
          httpStatus: response.status,
          status: body.status ?? null,
          adzunaAttempts: attempts,
          blockedAttempts,
          maxCalls,
          pages: pages.map((page) => ({
            page: page.input.page,
            query: page.input.query,
            returnedPostings: page.response.results.length,
          })),
          cumulativeUniquePostings: saved?.postings?.length ?? 0,
          relevantPostings: saved?.relevantPostings?.length ?? 0,
          mergedCorrectly,
          searchDecision: saved?.searchDecision ?? null,
          pendingNodes: snapshot?.next ?? [],
          graphErrors,
          providerMatchCount: body.searchResponse?.count ?? null,
          returnedPostings: body.searchResponse?.results?.length ?? 0,
        },
        secrets,
      ),
    );
    if (
      !response.ok ||
      !["search_completed", "limited_evidence"].includes(body.status ?? "") ||
      !body.searchResponse
    ) {
      process.exitCode = 1;
    }

    stage = "save_fixture";
    const fixture = serializeRedactedFixture(
      {
        fetchedAt: new Date().toISOString(),
        request,
        response: body,
        pages,
        graphState: saved,
        pendingNodes: snapshot?.next ?? [],
        graphErrors,
        verification: { maxCalls, attempts, blockedAttempts, mergedCorrectly },
      },
      secrets,
    );
    const folder = new URL("../../../../.local/adzuna/", import.meta.url);
    await mkdir(folder, { recursive: true });
    const path = fileURLToPath(
      new URL(`graph-data-analyst-bangalore-${Date.now()}.json`, folder),
    );
    await writeFile(path, fixture, { flag: "wx", mode: 0o600 });
    console.log(
      serializeRedactedFixture({ fixtureSaved: true, path }, secrets),
    );
  } catch {
    console.error(
      JSON.stringify({
        verificationFailed: true,
        stage,
        httpStatus,
        adzunaAttempts: attempts,
      }),
    );
    process.exitCode = 1;
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
}

try {
  const maxCalls = readVerificationBudget(process.argv.slice(2));
  if (maxCalls === null) {
    console.error("Not run: pass --live only after approving the call budget.");
    process.exitCode = 1;
  } else {
    await verifySearch(maxCalls);
  }
} catch {
  console.error(
    "Verification options, setup, or cleanup failed; no automatic retry.",
  );
  process.exitCode = 1;
}
