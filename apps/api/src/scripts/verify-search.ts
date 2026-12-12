import { once } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { createApp } from "../app.js";
import { createScoutGraph } from "../agent/graph.js";
import { createModel } from "../agent/model.js";
import { readAdzunaConfig, readGroqConfig } from "../config.js";
import { searchAdzunaPage } from "../jobs/adzuna-client.js";
import { adzunaSearchResponseSchema } from "../jobs/adzuna-schemas.js";
import { serializeRedactedFixture } from "./redact-fixture.js";

const verificationResponseSchema = z.looseObject({
  status: z.string().optional(),
  searchResponse: adzunaSearchResponseSchema.nullish(),
});

async function verifySearch() {
  const credentials = readAdzunaConfig();
  const groq = readGroqConfig();
  const secrets = [credentials.appId, credentials.appKey, groq.apiKey];
  let attempts = 0;
  let stage = "start_server";
  let httpStatus: number | null = null;
  const oneAttempt: typeof fetch = async (...args) => {
    if (attempts >= 1) throw new Error("Live call limit reached");
    attempts += 1;
    return fetch(...args);
  };
  const search: typeof searchAdzunaPage = (input) =>
    searchAdzunaPage(input, credentials, oneAttempt);
  const graph = createScoutGraph(createModel(groq), search);
  const server = createApp(graph).listen(0, "127.0.0.1");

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
      signal: AbortSignal.timeout(90_000),
    });
    httpStatus = response.status;
    stage = "read_response";
    const body = verificationResponseSchema.parse(await response.json());

    // Retain the run outcome even if fixture serialization or disk writing fails.
    console.log(
      serializeRedactedFixture(
        {
          httpStatus: response.status,
          status: body.status ?? null,
          adzunaAttempts: attempts,
          providerMatchCount: body.searchResponse?.count ?? null,
          returnedPostings: body.searchResponse?.results?.length ?? 0,
        },
        secrets,
      ),
    );
    if (
      !response.ok ||
      body.status !== "search_completed" ||
      !body.searchResponse
    ) {
      process.exitCode = 1;
      return;
    }

    stage = "save_fixture";
    const fixture = serializeRedactedFixture(
      {
        fetchedAt: new Date().toISOString(),
        request,
        response: body,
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

if (process.argv[2] !== "--live") {
  console.error("Not run: pass --live only after approving one Adzuna call.");
  process.exitCode = 1;
} else {
  await verifySearch().catch(() => {
    console.error("Verification setup or cleanup failed; no automatic retry.");
    process.exitCode = 1;
  });
}
