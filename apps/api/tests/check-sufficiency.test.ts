import { expect, it } from "vitest";
import { checkSufficiency } from "../src/agent/nodes/check-sufficiency.js";

const state = {
  maxSearchCalls: 4,
  searchPlan: {
    country: "in" as const,
    titleVariants: ["Data Analyst"],
    location: "Bangalore",
    postedWithinDays: 30,
    targetPostings: 100,
  },
  searchProgress: {
    lastSearch: {
      country: "in" as const,
      query: "Data Analyst",
      location: "Bangalore",
      page: 1,
      resultsPerPage: 50,
      maxDaysOld: 30,
    },
    searchAttempts: 1,
    broadeningAttempts: 0,
    triedQueries: ["Data Analyst"],
  },
  searchResponse: {
    count: 212,
    results: Array.from({ length: 50 }, (_, id) => ({
      id: String(id),
      title: "Data Analyst",
      description: "SQL",
      created: "2026-12-12",
    })),
  },
  relevantPostings: [],
  searchError: null,
};

it("calculates a next-page decision from recorded search metadata", () => {
  expect(checkSufficiency(state)).toEqual({
    searchDecision: {
      action: "fetch_next_page",
      reason: "more_pages_available",
      targetMet: false,
      nextPage: 2,
    },
  });
});

it("uses the recorded attempt budget", () => {
  expect(
    checkSufficiency({
      ...state,
      searchProgress: { ...state.searchProgress, searchAttempts: 4 },
    }).searchDecision,
  ).toMatchObject({
    action: "analyse",
    reason: "call_budget_reached",
    targetMet: false,
  });
});

it.each([
  { searchPlan: null },
  { searchResponse: null },
  { searchProgress: { ...state.searchProgress, lastSearch: null } },
  { searchError: { code: "HTTP_ERROR" as const, status: 429 } },
])(
  "does not make a sufficiency claim without a successful recorded search: %j",
  (override) => {
    expect(() => checkSufficiency({ ...state, ...override })).toThrow(
      "A successful recorded search is required before checking sufficiency",
    );
  },
);
