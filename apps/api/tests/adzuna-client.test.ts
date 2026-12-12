import { expect, it, vi } from "vitest";
import { searchAdzunaPage } from "../src/jobs/adzuna-client.js";

const credentials = { appId: "test-app-id", appKey: "test-secret-key" };
const input = {
  country: "in" as const,
  query: "Data Analyst",
  location: "Bangalore",
};
const page = {
  count: 1,
  results: [
    {
      id: "123",
      title: "Data Analyst",
      description: "SQL and Excel",
      created: "2026-12-12T10:00:00Z",
    },
  ],
};

it("builds one authenticated search request and returns validated data", async () => {
  const transport = vi
    .fn<typeof fetch>()
    .mockResolvedValue(Response.json(page));
  expect(await searchAdzunaPage(input, credentials, transport)).toEqual(page);
  expect(transport).toHaveBeenCalledTimes(1);
  const [url, options] = transport.mock.calls[0]!;
  const parsedUrl = new URL(String(url));
  expect(parsedUrl.origin).toBe("https://api.adzuna.com");
  expect(parsedUrl.pathname).toBe("/v1/api/jobs/in/search/1");
  expect(Object.fromEntries(parsedUrl.searchParams)).toEqual({
    app_id: "test-app-id",
    app_key: "test-secret-key",
    what: "Data Analyst",
    where: "Bangalore",
    results_per_page: "50",
    max_days_old: "30",
    sort_by: "date",
  });
  expect(options?.headers).toEqual({ Accept: "application/json" });
  expect(options?.signal).toBeInstanceOf(AbortSignal);
  expect(options?.redirect).toBe("error");
});

it("uses explicitly requested pagination and filters", async () => {
  const transport = vi
    .fn<typeof fetch>()
    .mockResolvedValue(Response.json(page));
  await searchAdzunaPage(
    {
      ...input,
      country: "us",
      location: "Austin, Texas",
      page: 2,
      resultsPerPage: 20,
      maxDaysOld: 60,
    },
    credentials,
    transport,
  );
  const url = new URL(String(transport.mock.calls[0]![0]));
  expect(url.pathname).toBe("/v1/api/jobs/us/search/2");
  expect(url.searchParams.get("where")).toBe("Austin, Texas");
  expect(url.searchParams.get("results_per_page")).toBe("20");
  expect(url.searchParams.get("max_days_old")).toBe("60");
});

it("rejects invalid input before spending a call", async () => {
  const transport = vi.fn<typeof fetch>();
  await expect(
    searchAdzunaPage({ ...input, page: 0 }, credentials, transport),
  ).rejects.toThrow();
  expect(transport).not.toHaveBeenCalled();
});

it.each([400, 401, 403, 404, 410, 429, 500])(
  "reports HTTP %i without retrying or exposing provider response bodies",
  async (status) => {
    const transport = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("test-secret-key", { status }));
    await expect(
      searchAdzunaPage(input, credentials, transport),
    ).rejects.toMatchObject({ code: "HTTP_ERROR", status });
    expect(transport).toHaveBeenCalledTimes(1);
  },
);

it("redacts network errors that might contain credential-bearing URLs", async () => {
  const transport = vi
    .fn<typeof fetch>()
    .mockRejectedValue(
      new Error("Failed: https://api.adzuna.com/?app_key=test-secret-key"),
    );
  const error = await searchAdzunaPage(input, credentials, transport).catch(
    (failure: unknown) => failure,
  );
  expect(error).toBeInstanceOf(Error);
  expect(error).toMatchObject({ code: "NETWORK_ERROR" });
  expect((error as Error).message).toBe("Adzuna request failed: NETWORK_ERROR");
  expect((error as Error).cause).toBeUndefined();
  expect(transport).toHaveBeenCalledTimes(1);
});

it("reports a timeout without retrying", async () => {
  const transport = vi
    .fn<typeof fetch>()
    .mockRejectedValue(new DOMException("Request timed out", "TimeoutError"));
  await expect(
    searchAdzunaPage(input, credentials, transport),
  ).rejects.toMatchObject({ code: "TIMEOUT" });
  expect(transport).toHaveBeenCalledTimes(1);
});

it("rejects non-JSON responses", async () => {
  const transport = vi
    .fn<typeof fetch>()
    .mockResolvedValue(new Response("<html>error</html>"));
  await expect(
    searchAdzunaPage(input, credentials, transport),
  ).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
});

it("rejects JSON that is not a search-results response", async () => {
  const transport = vi
    .fn<typeof fetch>()
    .mockResolvedValue(Response.json({ exception: "AUTH_FAIL" }));
  await expect(
    searchAdzunaPage(input, credentials, transport),
  ).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
});
