import { expect, it, vi } from "vitest";
import { createBroadenSearchNode } from "../src/agent/nodes/broaden-search.js";
import { AdzunaApiError } from "../src/jobs/adzuna-client.js";

const lastSearch = {
  country: "in" as const,
  query: "Data Analyst",
  location: "Bangalore",
  page: 2,
  resultsPerPage: 50,
  maxDaysOld: 30,
};
const state = {
  maxSearchCalls: 4,
  searchPlan: {
    country: "in" as const,
    titleVariants: [
      "Data Analyst",
      "data analyst",
      "BI Analyst",
      "Reporting Analyst",
    ],
    location: "Bangalore",
    postedWithinDays: 30,
    targetPostings: 100,
  },
  searchProgress: {
    lastSearch,
    searchAttempts: 1,
    broadeningAttempts: 0,
    triedQueries: ["Data Analyst"],
  },
  searchDecision: {
    action: "broaden_search" as const,
    reason: "current_search_exhausted" as const,
    targetMet: false,
    nextPage: null,
  },
  searchResponse: { count: 0, results: [] },
  searchError: null,
};

it("starts the next unused title variant at page one with all other filters preserved", async () => {
  const page = { count: 0, results: [] };
  const search = vi.fn().mockResolvedValue(page);
  const result = await createBroadenSearchNode(search)(state);
  expect(search).toHaveBeenCalledExactlyOnceWith({
    ...lastSearch,
    query: "BI Analyst",
    page: 1,
  });
  expect(result.searchProgress).toEqual({
    lastSearch: { ...lastSearch, query: "BI Analyst", page: 1 },
    searchAttempts: 2,
    broadeningAttempts: 1,
    triedQueries: ["Data Analyst", "BI Analyst"],
  });
  expect(result.searchResponse).toEqual(page);
  expect(result.searchError).toBeNull();
});

it.each([
  { searchDecision: null },
  { searchPlan: null },
  { searchProgress: { ...state.searchProgress, broadeningAttempts: 2 } },
  { searchProgress: { ...state.searchProgress, searchAttempts: 4 } },
  { maxSearchCalls: 1 },
  {
    searchPlan: {
      ...state.searchPlan,
      titleVariants: ["Data Analyst", "data analyst"],
    },
  },
])(
  "rejects unsafe or exhausted broadening without calling the provider: %j",
  async (override) => {
    const search = vi.fn();
    await expect(
      createBroadenSearchNode(search)({ ...state, ...override }),
    ).rejects.toThrow();
    expect(search).not.toHaveBeenCalled();
  },
);

it("counts a failed broadened call and retains earlier evidence without retry", async () => {
  const search = vi
    .fn()
    .mockRejectedValue(new AdzunaApiError("HTTP_ERROR", 429));
  const result = await createBroadenSearchNode(search)(state);
  expect(result.searchProgress.searchAttempts).toBe(2);
  expect(result.searchProgress.broadeningAttempts).toBe(1);
  expect(result.searchResponse).toEqual(state.searchResponse);
  expect(result.searchError).toEqual({ code: "HTTP_ERROR", status: 429 });
  expect(search).toHaveBeenCalledTimes(1);
});
