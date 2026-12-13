import { END, MemorySaver, START, StateGraph } from "@langchain/langgraph";
import { expect, it } from "vitest";
import { ScoutState } from "../src/agent/state.js";
import { summarizeMarket } from "../src/agent/market-statistics.js";

it("initializes clarification state without losing the hiring request", async () => {
  const graph = new StateGraph(ScoutState)
    .addNode("inspect", () => ({}))
    .addEdge(START, "inspect")
    .addEdge("inspect", END)
    .compile();
  const request = { role: "Engineer", location: "Texas" };
  const result = await graph.invoke({ request });

  expect(result).toEqual({
    request,
    clarity: "unchecked",
    questions: [],
    clarificationHistory: [],
    clarificationAttempts: 0,
    searchPlan: null,
    searchResponse: null,
    postings: [],
    relevantPostings: [],
    excludedPostings: [],
    postingSkills: [],
    skillFrequencies: [],
    skillInputTruncatedIds: [],
    marketStats: null,
    brief: null,
    searchProgress: {
      lastSearch: null,
      searchAttempts: 0,
      broadeningAttempts: 0,
      triedQueries: [],
    },
    searchDecision: null,
    maxSearchCalls: 4,
    searchError: null,
  });
});

it("checkpoints search progress and a decision without losing the request", async () => {
  const searchProgress = {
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
  };
  const searchDecision = {
    action: "fetch_next_page" as const,
    reason: "more_pages_available" as const,
    targetMet: false,
    nextPage: 2,
  };
  const graph = new StateGraph(ScoutState)
    .addNode("record", () => ({ searchProgress, searchDecision }))
    .addEdge(START, "record")
    .addEdge("record", END)
    .compile({ checkpointer: new MemorySaver() });
  const request = { role: "Data Analyst", location: "Bangalore" };
  const config = { configurable: { thread_id: "search-progress" } };
  await graph.invoke({ request }, config);
  const saved = await graph.getState(config);

  expect(saved.values.searchProgress).toEqual(searchProgress);
  expect(saved.values.searchDecision).toEqual(searchDecision);
  expect(saved.values.request).toEqual(request);
  expect(saved.values.postings).toEqual([]);
});

it("applies a partial update while preserving other state fields", async () => {
  const graph = new StateGraph(ScoutState)
    .addNode("assess", () => ({
      clarity: "needs_clarification" as const,
      questions: ["Which engineering discipline?"],
    }))
    .addEdge(START, "assess")
    .addEdge("assess", END)
    .compile();
  const request = { role: "Engineer", location: "Texas" };
  const result = await graph.invoke({ request });

  expect(result.request).toEqual(request);
  expect(result.clarity).toBe("needs_clarification");
  expect(result.questions).toEqual(["Which engineering discipline?"]);
  expect(result.clarificationAttempts).toBe(0);
});

it("checkpoints skill evidence and truncation metadata as a partial state update", async () => {
  const postingSkills = [
    {
      id: "job-1",
      skills: [{ name: "SQL", evidence: "SQL queries" }],
    },
  ];
  const graph = new StateGraph(ScoutState)
    .addNode("recordSkills", () => ({
      postingSkills,
      skillInputTruncatedIds: ["job-1"],
    }))
    .addEdge(START, "recordSkills")
    .addEdge("recordSkills", END)
    .compile({ checkpointer: new MemorySaver() });
  const request = { role: "Data Analyst", location: "Bangalore" };
  const config = { configurable: { thread_id: "skill-evidence" } };
  await graph.invoke({ request }, config);
  const saved = await graph.getState(config);

  expect(saved.values.postingSkills).toEqual(postingSkills);
  expect(saved.values.skillInputTruncatedIds).toEqual(["job-1"]);
  expect(saved.values.request).toEqual(request);
});

it("checkpoints market statistics without replacing other state fields", async () => {
  const marketStats = summarizeMarket([], new Date("2026-12-12T12:00:00Z"));
  const graph = new StateGraph(ScoutState)
    .addNode("recordStats", () => ({ marketStats }))
    .addEdge(START, "recordStats")
    .addEdge("recordStats", END)
    .compile({ checkpointer: new MemorySaver() });
  const request = { role: "Data Analyst", location: "Bangalore" };
  const config = { configurable: { thread_id: "market-statistics" } };
  await graph.invoke({ request }, config);
  const saved = await graph.getState(config);

  expect(saved.values.marketStats).toEqual(marketStats);
  expect(saved.values.request).toEqual(request);
  expect(saved.values.postingSkills).toEqual([]);
});
