import { AIMessage } from "@langchain/core/messages";
import { expect, it, vi } from "vitest";
import { executeSearch } from "../src/agent/execute-search.js";
import { AdzunaApiError } from "../src/jobs/adzuna-client.js";
import { createSearchJobsTool } from "../src/jobs/search-jobs-tool.js";

const call = {
  id: "call_search",
  name: "search_jobs",
  args: { country: "in", query: "Data Analyst", location: "Bangalore" },
};

it("executes one validated tool request and returns the search page", async () => {
  const page = { count: 212, results: [] };
  const search = vi.fn().mockResolvedValue(page);
  const response = new AIMessage({ content: "", tool_calls: [call] });

  expect(await executeSearch(response, createSearchJobsTool(search))).toEqual(
    page,
  );
  expect(search).toHaveBeenCalledExactlyOnceWith({
    ...call.args,
    page: 1,
    resultsPerPage: 50,
    maxDaysOld: 30,
  });
});

it.each([
  [],
  [call, { ...call, id: "call_second" }],
  [{ ...call, name: "unknown_tool" }],
  [{ ...call, args: { ...call.args, page: 0 } }],
])("rejects unusable tool requests without searching: %j", async (calls) => {
  const search = vi.fn();
  const response = new AIMessage({ content: "", tool_calls: calls });

  await expect(
    executeSearch(response, createSearchJobsTool(search)),
  ).rejects.toThrow();
  expect(search).not.toHaveBeenCalled();
});

it("rejects malformed tool calls even alongside a valid request", async () => {
  const search = vi.fn();
  const response = new AIMessage({
    content: "",
    tool_calls: [call],
    invalid_tool_calls: [
      {
        id: "call_invalid",
        name: "search_jobs",
        args: "{",
        error: "Invalid JSON",
      },
    ],
  });

  await expect(
    executeSearch(response, createSearchJobsTool(search)),
  ).rejects.toThrow();
  expect(search).not.toHaveBeenCalled();
});

it("propagates sanitized API failures without retrying", async () => {
  const failure = new AdzunaApiError("HTTP_ERROR", 429);
  const search = vi.fn().mockRejectedValue(failure);
  const response = new AIMessage({ content: "", tool_calls: [call] });

  await expect(
    executeSearch(response, createSearchJobsTool(search)),
  ).rejects.toBe(failure);
  expect(search).toHaveBeenCalledTimes(1);
});
