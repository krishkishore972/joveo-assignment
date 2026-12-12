import type { z } from "zod";
import { readAdzunaConfig } from "../config.js";
import {
  adzunaSearchInputSchema,
  adzunaSearchResponseSchema,
  type AdzunaSearchResponse,
} from "./adzuna-schemas.js";

type AdzunaErrorCode =
  "HTTP_ERROR" | "NETWORK_ERROR" | "TIMEOUT" | "INVALID_RESPONSE";

export class AdzunaApiError extends Error {
  constructor(
    readonly code: AdzunaErrorCode,
    readonly status?: number,
  ) {
    super(`Adzuna request failed: ${code}${status ? ` (${status})` : ""}`);
    this.name = "AdzunaApiError";
  }
}

export async function searchAdzunaPage(
  input: z.input<typeof adzunaSearchInputSchema>,
  credentials = readAdzunaConfig(),
  request: typeof fetch = fetch,
): Promise<AdzunaSearchResponse> {
  const args = adzunaSearchInputSchema.parse(input);
  const url = new URL(
    `https://api.adzuna.com/v1/api/jobs/${args.country}/search/${args.page}`,
  );
  url.search = new URLSearchParams({
    app_id: credentials.appId,
    app_key: credentials.appKey,
    what: args.query,
    where: args.location,
    results_per_page: String(args.resultsPerPage),
    max_days_old: String(args.maxDaysOld),
    // Adzuna rejects sort_dir for this endpoint; sort_by=date is already
    // newest-first.
    sort_by: "date",
  }).toString();

  try {
    const response = await request(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10_000),
      redirect: "error",
    });
    if (!response.ok) {
      throw new AdzunaApiError("HTTP_ERROR", response.status);
    }

    const payload: unknown = await response.json();
    const result = adzunaSearchResponseSchema.safeParse(payload);
    if (!result.success) throw new AdzunaApiError("INVALID_RESPONSE");
    return result.data;
  } catch (error) {
    if (error instanceof AdzunaApiError) throw error;
    if (error instanceof SyntaxError)
      throw new AdzunaApiError("INVALID_RESPONSE");
    if (
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError")
    ) {
      throw new AdzunaApiError("TIMEOUT");
    }
    // Original errors may contain a URL with the API credentials.
    throw new AdzunaApiError("NETWORK_ERROR");
  }
}
