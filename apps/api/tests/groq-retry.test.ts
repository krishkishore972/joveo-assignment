import { expect, it, vi } from "vitest";
import { invokeWithGroqRetry } from "../src/agent/groq-retry.js";

function tpmError(
  message = "Rate limit on tokens per minute (TPM): Limit 8000, Used 4506, Requested 3727. Please try again in 1.7475s. See https://console.groq.com/settings/billing",
) {
  return Object.assign(new Error(message), {
    status: 429,
    name: "RateLimitQuotaExhaustedError",
    rateLimitType: "stop",
    rateLimitReason: "quota_message",
  });
}

it("retries the failed operation after Groq's temporary TPM hint despite the billing URL", async () => {
  const operation = vi
    .fn()
    .mockRejectedValueOnce(tpmError())
    .mockResolvedValue("ok");
  const wait = vi.fn().mockResolvedValue(undefined);
  expect(await invokeWithGroqRetry(operation, wait)).toBe("ok");
  expect(operation).toHaveBeenCalledTimes(2);
  expect(wait).toHaveBeenCalledExactlyOnceWith(1748);
});

it("stops after two retries and preserves the original provider error", async () => {
  const error = tpmError();
  const operation = vi.fn().mockRejectedValue(error);
  const wait = vi.fn().mockResolvedValue(undefined);
  await expect(invokeWithGroqRetry(operation, wait)).rejects.toBe(error);
  expect(operation).toHaveBeenCalledTimes(3);
  expect(wait).toHaveBeenCalledTimes(2);
});

it("prefers the retry-after header when it is available", async () => {
  const error = Object.assign(tpmError(), {
    headers: new Headers({ "retry-after": "2" }),
  });
  const operation = vi
    .fn()
    .mockRejectedValueOnce(error)
    .mockResolvedValue("ok");
  const wait = vi.fn().mockResolvedValue(undefined);
  await invokeWithGroqRetry(operation, wait);
  expect(wait).toHaveBeenCalledExactlyOnceWith(2000);
});

it("does not retry before a longer TPM body hint when the header is shorter", async () => {
  const error = Object.assign(tpmError(
    "Tokens per minute (TPM): Limit 8000, Used 5969, Requested 3787. Please try again in 13.17s.",
  ), { headers: new Headers({ "retry-after": "1" }) });
  const operation = vi.fn().mockRejectedValueOnce(error).mockResolvedValue("ok");
  const wait = vi.fn().mockResolvedValue(undefined);
  expect(await invokeWithGroqRetry(operation, wait)).toBe("ok");
  expect(wait).toHaveBeenCalledExactlyOnceWith(13170);
});

it("does not use a shorter header to bypass the sixty-second recovery budget", async () => {
  const error = Object.assign(tpmError(
    "Tokens per minute (TPM) limit reached. Please try again in 2m.",
  ), { headers: new Headers({ "retry-after": "1" }) });
  const operation = vi.fn().mockRejectedValue(error);
  const wait = vi.fn();
  await expect(invokeWithGroqRetry(operation, wait)).rejects.toBe(error);
  expect(operation).toHaveBeenCalledTimes(1);
  expect(wait).not.toHaveBeenCalled();
});

it.each([
  Object.assign(new Error("Invalid API key"), { status: 401 }),
  Object.assign(new Error("Billing quota exhausted"), { status: 429 }),
  Object.assign(new Error("Daily tokens per day (TPD) limit reached"), {
    status: 429,
  }),
  tpmError(
    "Tokens per minute (TPM) limit reached without a usable retry hint.",
  ),
  tpmError(
    "Tokens per minute (TPM): Limit 8000, Used 0, Requested 9000. Try again in 1s.",
  ),
  tpmError("Tokens per minute (TPM) limit reached. Try again in 2m."),
  new Error("Relevance decisions must cover every batch posting exactly once"),
])(
  "does not retry permanent, oversized, unknown, or over-budget failures: %s",
  async (error) => {
    const operation = vi.fn().mockRejectedValue(error);
    const wait = vi.fn();
    await expect(invokeWithGroqRetry(operation, wait)).rejects.toBe(error);
    expect(operation).toHaveBeenCalledTimes(1);
    expect(wait).not.toHaveBeenCalled();
  },
);
