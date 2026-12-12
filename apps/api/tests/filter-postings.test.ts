import { ChatGroq } from "@langchain/groq";
import { expect, it, vi } from "vitest";
import { createFilterPostingsNode } from "../src/agent/nodes/filter-postings.js";
import { normalizePostings } from "../src/jobs/normalize-postings.js";

const postings = normalizePostings(
  [
    {
      id: "123",
      title: "Data Analyst",
      description: "SQL analysis",
      created: "2026-12-12",
    },
    {
      id: "456",
      title: "Sales Manager",
      description: "Manage a sales team",
      created: "2026-12-12",
    },
  ],
  "in",
);
const state = {
  request: { role: "Data Analyst", location: "Bangalore" },
  clarificationHistory: [],
  searchPlan: {
    country: "in" as const,
    titleVariants: ["Data Analyst"],
    location: "Bangalore",
    postedWithinDays: 30,
    targetPostings: 100,
  },
  postings,
};

function fakeModel(decide: (input: typeof state) => unknown) {
  const transport = vi.fn(async (_url: unknown, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    const input = JSON.parse(body.messages.at(-1).content);
    return Response.json({
      id: "relevance-test",
      object: "chat.completion",
      created: 0,
      model: "openai/gpt-oss-120b",
      choices: [
        {
          index: 0,
          finish_reason: "stop",
          message: {
            role: "assistant",
            content: JSON.stringify(decide(input)),
          },
        },
      ],
    });
  });
  return {
    transport,
    model: new ChatGroq({
      apiKey: "test-key",
      model: "openai/gpt-oss-120b",
      maxRetries: 0,
      fetch: transport,
    }),
  };
}

it("keeps relevant postings and records exclusions without changing the original list", async () => {
  const { model } = fakeModel(() => ({
    decisions: [
      {
        id: "456",
        relevant: false,
        reason: "Sales management is not data analysis.",
      },
      { id: "123", relevant: true, reason: "The role matches." },
    ],
  }));
  const result = await createFilterPostingsNode(model)(state);

  expect(result).toEqual({
    relevantPostings: [postings[0]],
    excludedPostings: [
      { id: "456", reason: "Sales management is not data analysis." },
    ],
  });
  expect(state.postings).toHaveLength(2);
});

it.each([
  { decisions: [] },
  {
    decisions: [
      { id: "123", relevant: true, reason: "Matches" },
      { id: "123", relevant: true, reason: "Duplicate" },
    ],
  },
  {
    decisions: [
      { id: "123", relevant: true, reason: "Matches" },
      { id: "unknown", relevant: false, reason: "Unknown posting" },
    ],
  },
])(
  "rejects incomplete, duplicate, or invented decisions: %j",
  async ({ decisions }) => {
    const { model } = fakeModel(() => ({ decisions }));
    await expect(createFilterPostingsNode(model)(state)).rejects.toThrow(
      "Relevance decisions must cover every batch posting exactly once",
    );
  },
);

it("processes more than 200 postings in batches of at most 25", async () => {
  const batchSizes: number[] = [];
  const { model, transport } = fakeModel((input) => {
    batchSizes.push(input.postings.length);
    return {
      decisions: input.postings.map((posting) => ({
        id: posting.id,
        relevant: true,
        reason: "Matches",
      })),
    };
  });
  const manyPostings = Array.from({ length: 201 }, (_, index) => ({
    ...postings[0]!,
    id: String(index),
  }));
  const result = await createFilterPostingsNode(model)({
    ...state,
    postings: manyPostings,
  });

  expect(result.relevantPostings).toEqual(manyPostings);
  expect(batchSizes).toEqual([25, 25, 25, 25, 25, 25, 25, 25, 1]);
  expect(transport).toHaveBeenCalledTimes(9);
});

it("returns empty lists without a model call when no postings were fetched", async () => {
  const { model, transport } = fakeModel(() => ({ decisions: [] }));
  expect(
    await createFilterPostingsNode(model)({ ...state, postings: [] }),
  ).toEqual({ relevantPostings: [], excludedPostings: [] });
  expect(transport).not.toHaveBeenCalled();
});

it("requires the agreed search plan before classifying", async () => {
  const { model, transport } = fakeModel(() => ({ decisions: [] }));
  await expect(
    createFilterPostingsNode(model)({ ...state, searchPlan: null }),
  ).rejects.toThrow("A search plan is required before relevance filtering");
  expect(transport).not.toHaveBeenCalled();
});
