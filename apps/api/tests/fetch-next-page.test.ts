import { expect, it, vi } from "vitest";
import { createFetchNextPageNode } from "../src/agent/nodes/fetch-next-page.js";

const lastSearch = {
  country: "in" as const,
  query: "BI Analyst",
  location: "Bangalore",
  page: 1,
  resultsPerPage: 50,
  maxDaysOld: 30,
};
const state = {
  maxSearchCalls: 4,
  searchProgress: {
    lastSearch,
    searchAttempts: 1,
    broadeningAttempts: 0,
    triedQueries: ["BI Analyst"],
  },
  searchDecision: {
    action: "fetch_next_page" as const,
    reason: "more_pages_available" as const,
    targetMet: false,
    nextPage: 2,
  },
  searchResponse: { count: 212, results: [] },
  searchError: null,
};

it("fetches the exact next page without changing the chosen title variant", async () => {
  const page = { count: 212, results: [] };
  const search = vi.fn().mockResolvedValue(page);
  const result = await createFetchNextPageNode(search)(state);

  expect(search).toHaveBeenCalledExactlyOnceWith({ ...lastSearch, page: 2 });
  expect(result).toMatchObject({
    searchResponse: page,
    searchProgress: {
      lastSearch: { ...lastSearch, page: 2 },
      searchAttempts: 2,
      broadeningAttempts: 0,
    },
    searchDecision: null,
    searchError: null,
  });
});

it.each([
  { searchDecision: null },
  { searchDecision: { ...state.searchDecision, nextPage: 3 } },
  { searchProgress: { ...state.searchProgress, lastSearch: null } },
  { searchProgress: { ...state.searchProgress, searchAttempts: 4 } },
  { searchError: { code: "HTTP_ERROR" as const, status: 429 } },
])(
  "refuses an invalid or exhausted pagination request: %j",
  async (override) => {
    const search = vi.fn();
    await expect(
      createFetchNextPageNode(search)({ ...state, ...override }),
    ).rejects.toThrow();
    expect(search).not.toHaveBeenCalled();
  },
);
