import { afterEach, expect, it, vi } from "vitest";
import { createModel } from "../src/agent/model.js";
import { createAssessClarityNode } from "../src/agent/nodes/assess-clarity.js";

afterEach(() => vi.unstubAllGlobals());

function mockGroq(result: unknown) {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({
    id: "clarity-test",
    object: "chat.completion",
    created: 0,
    model: "openai/gpt-oss-120b",
    choices: [{
      index: 0,
      finish_reason: "stop",
      message: { role: "assistant", content: JSON.stringify(result) },
    }],
  })));
  return createAssessClarityNode(createModel({
    apiKey: "test-key",
    model: "openai/gpt-oss-120b",
  }));
}

const initialState = {
  clarity: "unchecked" as const,
  questions: [],
  clarificationHistory: [],
  clarificationAttempts: 0,
};

it("marks a clear request ready without questions", async () => {
  const node = mockGroq({ isClear: true, questions: [] });
  expect(await node({
    ...initialState,
    request: { role: "Data Analyst", location: "Bangalore" },
  })).toEqual({ clarity: "clear", questions: [] });
});

it("returns clarification questions for an ambiguous request", async () => {
  const node = mockGroq({
    isClear: false,
    questions: ["Which engineering discipline?", "Which city or all of Texas?"],
  });
  expect(await node({
    ...initialState,
    request: { role: "Engineer", location: "Texas" },
  })).toEqual({
    clarity: "needs_clarification",
    questions: ["Which engineering discipline?", "Which city or all of Texas?"],
  });
});

it.each([
  { isClear: false, questions: [] },
  { isClear: true, questions: ["Which city?"] },
  { isClear: false, questions: [""] },
  { isClear: false, questions: ["one", "two", "three", "four"] },
])("rejects inconsistent or invalid model output: %j", async (result) => {
  const node = mockGroq(result);
  await expect(node({
    ...initialState,
    request: { role: "Engineer", location: "Texas" },
  })).rejects.toThrow();
});
