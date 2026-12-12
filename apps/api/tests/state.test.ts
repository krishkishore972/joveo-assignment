import { END, START, StateGraph } from "@langchain/langgraph";
import { expect, it } from "vitest";
import { ScoutState } from "../src/agent/state.js";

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
  });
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
