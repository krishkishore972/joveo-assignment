import { expect, it, vi } from "vitest";
import { AdzunaApiError } from "../src/jobs/adzuna-client.js";
import { createSearchJobsTool } from "../src/jobs/search-jobs-tool.js";
import type {
  AdzunaSearchInput,
  AdzunaSearchResponse,
} from "../src/jobs/adzuna-schemas.js";

const input = {
  country: "in" as const,
  query: "Data Analyst",
  location: "Bangalore",
};

it("creates the tool without searching and forwards validated arguments on invocation", async () => {
  const page: AdzunaSearchResponse = { count: 0, results: [] };
  const search = vi
    .fn<(input: AdzunaSearchInput) => Promise<AdzunaSearchResponse>>()
    .mockResolvedValue(page);
  const tool = createSearchJobsTool(search);

  expect(tool.name).toBe("search_jobs");
  expect(search).not.toHaveBeenCalled();
  expect(await tool.invoke(input)).toEqual(page);
  expect(search).toHaveBeenCalledExactlyOnceWith({
    ...input,
    page: 1,
    resultsPerPage: 50,
    maxDaysOld: 30,
  });
});

it("rejects credential fields before calling the client", async () => {
  const search = vi.fn().mockResolvedValue({ count: 0, results: [] });
  const tool = createSearchJobsTool(search);

  await expect(
    tool.invoke({ ...input, appKey: "not-allowed" }),
  ).rejects.toThrow();
  expect(search).not.toHaveBeenCalled();
});

it("preserves sanitized client errors without retrying", async () => {
  const failure = new AdzunaApiError("HTTP_ERROR", 429);
  const search = vi.fn().mockRejectedValue(failure);
  const tool = createSearchJobsTool(search);

  await expect(tool.invoke(input)).rejects.toBe(failure);
  expect(search).toHaveBeenCalledTimes(1);
});
