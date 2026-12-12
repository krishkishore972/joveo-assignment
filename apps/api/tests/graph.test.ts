import { Command } from "@langchain/langgraph";
import { afterEach, expect, it, vi } from "vitest";
import { createScoutGraph } from "../src/agent/graph.js";
import { createModel } from "../src/agent/model.js";

afterEach(() => vi.unstubAllGlobals());

function graphWithResponse(
  isClear: boolean,
  questions: string[],
  clearOnResume = false,
) {
  let calls = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: unknown, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      const input = JSON.parse(body.messages.at(-1).content);
      const planning =
        body.response_format.json_schema.name === "job_search_plan";
      return Response.json({
        id: "graph-test",
        object: "chat.completion",
        created: 0,
        model: "openai/gpt-oss-120b",
        choices: [
          {
            index: 0,
            finish_reason: "stop",
            message: {
              role: "assistant",
              content: JSON.stringify(
                planning
                  ? {
                      titleVariants: [
                        input.request.role === "Engineer"
                          ? "Software Engineer"
                          : input.request.role,
                      ],
                      location: input.clarificationHistory.length
                        ? "Austin, Texas"
                        : input.request.location,
                      postedWithinDays: 30,
                      targetPostings: 100,
                    }
                  : clearOnResume && calls++ > 0
                    ? { isClear: true, questions: [] }
                    : { isClear, questions },
              ),
            },
          },
        ],
      });
    }),
  );
  return createScoutGraph(
    createModel({
      apiKey: "test-key",
      model: "openai/gpt-oss-120b",
    }),
  );
}

it("runs clarity assessment and preserves initialized state", async () => {
  const graph = graphWithResponse(true, []);
  const request = { role: "Data Analyst", location: "Bangalore" };
  const result = await graph.invoke(
    { request },
    { configurable: { thread_id: "clear" } },
  );

  expect(result).toEqual({
    request,
    clarity: "clear",
    questions: [],
    clarificationHistory: [],
    clarificationAttempts: 0,
    searchPlan: {
      titleVariants: ["Data Analyst"],
      location: "Bangalore",
      postedWithinDays: 30,
      targetPostings: 100,
    },
  });
  expect(result.__interrupt__).toBeUndefined();
});

it("returns questions for an ambiguous request without inventing answers", async () => {
  const questions = [
    "Which engineering discipline?",
    "Which city or statewide?",
  ];
  const graph = graphWithResponse(false, questions);
  const result = await graph.invoke(
    {
      request: { role: "Engineer", location: "Texas" },
    },
    { configurable: { thread_id: "ambiguous" } },
  );

  expect(result.clarity).toBe("needs_clarification");
  expect(result.questions).toEqual(questions);
  expect(result.clarificationHistory).toEqual([]);
  expect(result.clarificationAttempts).toBe(0);
  expect(result.searchPlan).toBeNull();
  expect(result.__interrupt__?.[0]?.value).toEqual({
    type: "clarification",
    questions,
  });
});

it("resumes the same thread, records answers once, and reassesses", async () => {
  const questions = ["Which discipline?", "Which city?"];
  const graph = graphWithResponse(false, questions, true);
  const config = { configurable: { thread_id: "resume" } };
  await graph.invoke(
    { request: { role: "Engineer", location: "Texas" } },
    config,
  );

  const result = await graph.invoke(
    new Command({ resume: "Software engineering in Austin" }),
    config,
  );
  expect(result.clarity).toBe("clear");
  expect(result.questions).toEqual([]);
  expect(result.clarificationAttempts).toBe(1);
  expect(result.searchPlan?.location).toBe("Austin, Texas");
  expect(result.clarificationHistory).toEqual([
    {
      questions,
      answer: "Software engineering in Austin",
    },
  ]);
  expect(result.__interrupt__).toBeUndefined();
});

it("stops after two vague answers without claiming the request is clear", async () => {
  const graph = graphWithResponse(false, ["Which discipline?"]);
  const config = { configurable: { thread_id: "vague" } };
  await graph.invoke(
    { request: { role: "Engineer", location: "Texas" } },
    config,
  );
  const first = await graph.invoke(new Command({ resume: "Any" }), config);
  expect(first.__interrupt__).toHaveLength(1);
  const final = await graph.invoke(new Command({ resume: "Not sure" }), config);
  expect(final.clarity).toBe("needs_clarification");
  expect(final.clarificationAttempts).toBe(2);
  expect(final.clarificationHistory).toHaveLength(2);
  expect(final.searchPlan).toBeNull();
  expect(final.__interrupt__).toBeUndefined();
});

it("allows a corrected resume after rejecting an empty answer", async () => {
  const graph = graphWithResponse(false, ["Which discipline?"], true);
  const config = { configurable: { thread_id: "invalid-answer" } };
  await graph.invoke(
    { request: { role: "Engineer", location: "Texas" } },
    config,
  );
  await expect(
    graph.invoke(new Command({ resume: " " }), config),
  ).rejects.toThrow();
  const result = await graph.invoke(
    new Command({ resume: "Software engineering, Austin" }),
    config,
  );
  expect(result.clarity).toBe("clear");
  expect(result.clarificationAttempts).toBe(1);
});

it("keeps the state of separate threads isolated", async () => {
  const graph = graphWithResponse(false, ["Which discipline?"]);
  const first = { configurable: { thread_id: "first" } };
  const second = { configurable: { thread_id: "second" } };
  await graph.invoke(
    { request: { role: "Engineer", location: "Texas" } },
    first,
  );
  await graph.invoke(
    { request: { role: "Engineer", location: "California" } },
    second,
  );
  await graph.invoke(new Command({ resume: "Not sure" }), first);
  const untouched = await graph.getState(second);
  expect(untouched.values.request.location).toBe("California");
  expect(untouched.values.clarificationHistory).toEqual([]);
  expect(untouched.values.clarificationAttempts).toBe(0);
  expect(untouched.next).toEqual(["clarify"]);
});
