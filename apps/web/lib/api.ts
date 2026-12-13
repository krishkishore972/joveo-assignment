import type { ApiIssue, HiringRequest, ScoutResponse } from "./types";

const configuredBaseUrl = process.env.NEXT_PUBLIC_API_URL?.trim();
export const apiBaseUrl = (
  configuredBaseUrl && configuredBaseUrl.length > 0
    ? configuredBaseUrl
    : "http://localhost:4000"
).replace(/\/+$/, "");

interface ErrorBody {
  error?: string;
  issues?: ApiIssue[];
  threadId?: string;
}

export class ApiError extends Error {
  constructor(
    readonly code: string,
    readonly status: number | null,
    message: string,
    readonly issues: ApiIssue[] = [],
    readonly threadId: string | null = null,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export interface Failure {
  title: string;
  message: string;
  issues: ApiIssue[];
  threadId?: string;
}

const errorTitles: Record<string, string> = {
  NETWORK_ERROR: "Cannot reach the API",
  INVALID_REQUEST: "Check the request",
  INVALID_JSON: "Invalid request",
  THREAD_NOT_FOUND: "Run not found",
  THREAD_NOT_PAUSED: "Run is not paused",
  INTERNAL_ERROR: "Unexpected server error",
  PAYLOAD_TOO_LARGE: "Request too large",
  UNKNOWN_ERROR: "Request failed",
};

const errorMessages: Record<string, string> = {
  NETWORK_ERROR: `The API at ${apiBaseUrl} did not respond. Check that it is running and that this origin is allowed.`,
  INVALID_REQUEST: "The API rejected one or more fields.",
  INVALID_JSON: "The API could not read the request body.",
  THREAD_NOT_FOUND:
    "This paused run is no longer available. The API may have restarted; start a new search.",
  THREAD_NOT_PAUSED:
    "This run is not waiting for an answer, so the reply could not be applied.",
  INTERNAL_ERROR:
    "The server hit an unexpected error and did not finish the run.",
  PAYLOAD_TOO_LARGE: "The request was larger than the API accepts.",
  UNKNOWN_ERROR: "The API returned an unexpected response.",
};

async function post<T>(path: string, payload: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new ApiError(
      "NETWORK_ERROR",
      null,
      errorMessages.NETWORK_ERROR ?? "",
    );
  }

  const body: unknown = await response.json().catch(() => null);

  // 201/200 results and 502 search failures return the run payload.
  if (body && typeof body === "object" && "status" in body) {
    return body as T;
  }

  const error = (body ?? {}) as ErrorBody;
  const code = error.error ?? "UNKNOWN_ERROR";
  throw new ApiError(
    code,
    response.status,
    errorMessages[code] ?? `The API returned HTTP ${response.status}.`,
    error.issues ?? [],
    error.threadId ?? null,
  );
}

export function createRequest(request: HiringRequest): Promise<ScoutResponse> {
  return post<ScoutResponse>("/requests", request);
}

export function resumeRequest(
  threadId: string,
  answer: string,
): Promise<ScoutResponse> {
  return post<ScoutResponse>(
    `/requests/${encodeURIComponent(threadId)}/resume`,
    { answer },
  );
}

export function toFailure(error: unknown): Failure {
  if (error instanceof ApiError) {
    return {
      title:
        errorTitles[error.code] ??
        errorTitles.UNKNOWN_ERROR ??
        "Request failed",
      message: error.message,
      issues: error.issues,
      ...(error.threadId ? { threadId: error.threadId } : {}),
    };
  }

  return {
    title: "Unexpected error",
    message:
      error instanceof Error
        ? error.message
        : "Something went wrong while contacting the API.",
    issues: [],
  };
}
