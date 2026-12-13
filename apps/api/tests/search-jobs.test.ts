import { ChatGroq } from "@langchain/groq";
import { expect, it, vi } from "vitest";
import { createSearchJobsNode } from "../src/agent/nodes/search-jobs.js";
import type { ScoutStateData } from "../src/agent/state.js";
import { AdzunaApiError } from "../src/jobs/adzuna-client.js";

const state: Pick<
  ScoutStateData,
  "clarity" | "searchPlan" | "searchProgress" | "maxSearchCalls"
> = {
  clarity: "clear",
  maxSearchCalls: 4,
  searchPlan: {
    country: "in",
    titleVariants: ["Data Analyst", "BI Analyst"],
    location: "Bangalore",
    postedWithinDays: 30,
    targetPostings: 100,
  },
  searchProgress: {
    lastSearch: null,
    searchAttempts: 0,
    broadeningAttempts: 0,
    triedQueries: [],
  },
};
const args = {
  country: "in",
  query: "Data Analyst",
  location: "Bangalore",
  page: 1,
  resultsPerPage: 50,
  maxDaysOld: 30,
};

function fakeModel(overrides = {}) {
  return new ChatGroq({
    apiKey: "test-key",
    model: "openai/gpt-oss-120b",
    maxRetries: 0,
    fetch: async () =>
      Response.json({
        id: "search-test",
        object: "chat.completion",
        created: 0,
        model: "openai/gpt-oss-120b",
        choices: [
          {
            index: 0,
            finish_reason: "tool_calls",
            message: {
              role: "assistant",
              content: null,
              tool_calls: [
                {
                  id: "call_search",
                  type: "function",
                  function: {
                    name: "search_jobs",
                    arguments: JSON.stringify({ ...args, ...overrides }),
                  },
                },
              ],
            },
          },
        ],
      }),
  });
}

it("uses the bound model and executes one search from the plan", async () => {
  const page = { count: 212, results: [] };
  const search = vi.fn().mockResolvedValue(page);
  const node = createSearchJobsNode(fakeModel(), search);

  expect(await node(state)).toEqual({
    searchResponse: page,
    searchProgress: {
      lastSearch: args,
      searchAttempts: 1,
      broadeningAttempts: 0,
      triedQueries: ["Data Analyst"],
    },
    searchError: null,
    searchDecision: null,
  });
  expect(search).toHaveBeenCalledExactlyOnceWith(args);
});

it("counts a failed API attempt and returns a sanitized failure update without retrying", async () => {
  const search = vi
    .fn()
    .mockRejectedValue(new AdzunaApiError("HTTP_ERROR", 429));
  const result = await createSearchJobsNode(fakeModel(), search)(state);

  expect(result).toEqual({
    searchResponse: null,
    searchProgress: {
      lastSearch: args,
      searchAttempts: 1,
      broadeningAttempts: 0,
      triedQueries: ["Data Analyst"],
    },
    searchError: { code: "HTTP_ERROR", status: 429 },
    searchDecision: null,
  });
  expect(search).toHaveBeenCalledTimes(1);
});

it("refuses a search after four attempts without calling the client", async () => {
  const search = vi.fn();
  const node = createSearchJobsNode(fakeModel(), search);

  await expect(
    node({
      ...state,
      searchProgress: { ...state.searchProgress, searchAttempts: 4 },
    }),
  ).rejects.toThrow("Search call budget reached");
  expect(search).not.toHaveBeenCalled();
});

it.each([
  { country: "us" },
  { query: "Civil Engineer" },
  { location: "Mumbai" },
  { page: 2 },
  { resultsPerPage: 20 },
  { maxDaysOld: 90 },
])("rejects searches outside the planned first page: %j", async (override) => {
  const search = vi.fn();
  const node = createSearchJobsNode(fakeModel(override), search);

  await expect(node(state)).rejects.toThrow(
    "Search arguments do not match the approved plan",
  );
  expect(search).not.toHaveBeenCalled();
});

it.each([
  { ...state, clarity: "needs_clarification" as const },
  { ...state, searchPlan: null },
])("requires a clear request and a plan", async (input) => {
  const search = vi.fn();
  const node = createSearchJobsNode(fakeModel(), search);

  await expect(node(input)).rejects.toThrow(
    "A clarified search plan is required",
  );
  expect(search).not.toHaveBeenCalled();
});
