import { setTimeout as delay } from "node:timers/promises";
import { parseRetryAfterMs } from "@langchain/core/utils/async_caller";

function temporaryTpmDelay(error: unknown): number | null {
  if (
    !(error instanceof Error) ||
    !("status" in error) ||
    error.status !== 429 ||
    !/tokens per minute|\bTPM\b/i.test(error.message) ||
    /insufficient[_ -]?quota|tokens per day|\bTPD\b|credit balance|out of credits|quota (?:has been )?exhausted/i.test(
      error.message,
    )
  )
    return null;

  const tokens = /Limit\s+(\d+).*Requested\s+(\d+)/i.exec(error.message);
  if (tokens && Number(tokens[2]) > Number(tokens[1])) return null;

  let retryAfter: string | null = null;
  if ("headers" in error && error.headers) {
    if (error.headers instanceof Headers) {
      retryAfter = error.headers.get("retry-after");
    } else if (typeof error.headers === "object") {
      const value =
        Reflect.get(error.headers, "retry-after") ??
        Reflect.get(error.headers, "Retry-After");
      if (typeof value === "string") retryAfter = value;
    }
  }
  const delays = [parseRetryAfterMs(retryAfter)];
  const hint =
    /(?:try again in|retry after)\s+(\d+(?:\.\d+)?)\s*(milliseconds?|ms|seconds?|s|minutes?|m)\b/i.exec(
      error.message,
    );
  if (hint) {
    const unit = hint[2]!.toLowerCase();
    const multiplier =
      unit === "ms" || unit.startsWith("millisecond")
        ? 1
        : unit === "m" || unit.startsWith("minute")
          ? 60_000
          : 1000;
    delays.push(Number(hint[1]) * multiplier);
  }
  const usable = delays.filter((value): value is number =>
    value !== undefined && Number.isFinite(value) && value >= 0,
  );
  if (!usable.length) return null;
  // Header precision must not shorten a more conservative provider body hint.
  const milliseconds = Math.max(...usable);
  return milliseconds <= 60_000 ? Math.ceil(milliseconds) : null;
}

export async function invokeWithGroqRetry<T>(
  operation: () => Promise<T>,
  wait: (milliseconds: number) => Promise<void> = delay,
): Promise<T> {
  for (let retries = 0; ; retries += 1) {
    try {
      return await operation();
    } catch (error) {
      const milliseconds = temporaryTpmDelay(error);
      if (retries >= 2 || milliseconds === null) throw error;
      await wait(milliseconds);
    }
  }
}
