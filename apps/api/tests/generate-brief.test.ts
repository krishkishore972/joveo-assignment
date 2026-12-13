import { ChatGroq } from "@langchain/groq";
import { expect, it, vi } from "vitest";
import { createGenerateBriefNode } from "../src/agent/nodes/generate-brief.js";
import { briefInput } from "./fixtures/brief-input.js";

function fakeModel(summaries: unknown[]) {
  let index = 0;
  const transport = vi.fn(async (_url: unknown, init: RequestInit) => {
    const request = JSON.parse(String(init.body));
    expect(request.response_format.json_schema.name).toBe("brief_narrative");
    expect(request.tools).toBeUndefined();
    return Response.json({
      id: "brief-test", object: "chat.completion", created: 0,
      model: "openai/gpt-oss-120b",
      choices: [{
        index: 0, finish_reason: "stop",
        message: { role: "assistant", content: JSON.stringify({ summary: summaries[Math.min(index++, summaries.length - 1)] }) },
      }],
    });
  });
  return {
    transport,
    model: new ChatGroq({ apiKey: "test-key", model: "openai/gpt-oss-120b", maxRetries: 0, fetch: transport }),
  };
}

const summary = [
  "The retrieved sample contains postings for the agreed role and location.",
  "Salary recommendations require comparable pay evidence that is not available here.",
];

it("combines structured narrative with deterministic, validated facts", async () => {
  const { model, transport } = fakeModel([summary]);
  const { brief } = await createGenerateBriefNode(model)(briefInput());
  expect(brief.summary).toEqual(summary);
  expect(brief.statistics.sampleSize).toBe(2);
  expect(brief.recommendations.salaryBand).toBeNull();
  expect(transport).toHaveBeenCalledTimes(1);
});

it("uses a deterministic empty-evidence brief without a model call", async () => {
  const { model, transport } = fakeModel([summary]);
  const { brief } = await createGenerateBriefNode(model)(briefInput(0));
  expect(brief.statistics.sampleSize).toBe(0);
  expect(transport).not.toHaveBeenCalled();
});

it("corrects unsupported numerical prose rather than copying invented statistics", async () => {
  const { model, transport } = fakeModel([
    ["There are 999 postings.", "The salary is 500000 USD."],
    summary,
  ]);
  const result = await createGenerateBriefNode(model)(briefInput());
  expect(result.brief.summary).toEqual(summary);
  expect(transport).toHaveBeenCalledTimes(2);
});

it("stops after two corrective attempts for persistently malformed narrative", async () => {
  const { model, transport } = fakeModel([["Only one sentence."]]);
  await expect(createGenerateBriefNode(model)(briefInput())).rejects.toThrow("Invalid brief narrative");
  expect(transport).toHaveBeenCalledTimes(3);
});
