import { ChatGroq } from "@langchain/groq";
import { expect, it } from "vitest";
import { createPlanSearchNode } from "../src/agent/nodes/plan-search.js";
import { searchPlanSchema } from "../src/agent/schemas.js";

it("builds a plan using the request and clarification answers", async () => {
  let modelInput = "";
  const plan = {
    country: "us",
    titleVariants: ["Software Engineer", "Software Developer"],
    location: "Austin, Texas",
    postedWithinDays: 30,
    targetPostings: 100,
  };
  const model = new ChatGroq({
    apiKey: "test-key",
    model: "openai/gpt-oss-120b",
    fetch: async (_url: unknown, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      modelInput = body.messages.at(-1).content;
      return Response.json({
        id: "plan-test",
        object: "chat.completion",
        created: 0,
        model: "openai/gpt-oss-120b",
        choices: [{
          index: 0,
          finish_reason: "stop",
          message: { role: "assistant", content: JSON.stringify(plan) },
        }],
      });
    },
  });
  const result = await createPlanSearchNode(model)({
    request: { role: "Engineer", location: "Texas" },
    clarity: "clear",
    questions: [],
    clarificationAttempts: 1,
    clarificationHistory: [{
      questions: ["Which discipline?", "Which city?"],
      answer: "Software engineer in Austin, Texas",
    }],
    searchPlan: null,
  });
  expect(result).toEqual({ searchPlan: plan });
  expect(JSON.parse(modelInput).clarificationHistory[0].answer)
    .toBe("Software engineer in Austin, Texas");
});

it.each([
  { country: "us", titleVariants: [], location: "Austin", postedWithinDays: 30, targetPostings: 100 },
  { country: "us", titleVariants: ["Engineer"], location: " ", postedWithinDays: 30, targetPostings: 100 },
  { country: "us", titleVariants: ["Engineer"], location: "Austin", postedWithinDays: 0, targetPostings: 100 },
  { country: "us", titleVariants: ["Engineer"], location: "Austin", postedWithinDays: 30, targetPostings: 501 },
])("rejects invalid search plans: %j", (plan) => {
  expect(searchPlanSchema.safeParse(plan).success).toBe(false);
});

it.each([undefined, "xx", "US"])("rejects missing or unsupported country %j", (country) => {
  expect(searchPlanSchema.safeParse({
    country,
    titleVariants: ["Software Engineer"],
    location: "Austin, Texas",
    postedWithinDays: 30,
    targetPostings: 100,
  }).success).toBe(false);
});

it("does not plan a search while the request is still ambiguous", async () => {
  const node = createPlanSearchNode(new ChatGroq({
    apiKey: "test-key",
    model: "openai/gpt-oss-120b",
  }));
  await expect(node({
    request: { role: "Engineer", location: "Texas" },
    clarity: "needs_clarification",
    questions: ["Which discipline?"],
    clarificationAttempts: 0,
    clarificationHistory: [],
    searchPlan: null,
  })).rejects.toThrow("Clarify the hiring request");
});
