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
  relevantPostings: [],
  excludedPostings: [],
};

function fakeModel(decide: (input: typeof state) => unknown) {
  const transport = vi.fn(async (_url: unknown, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    const input = JSON.parse(body.messages.at(-1).content);
    const output = decide(input) as { decisions: Array<Record<string, unknown>> };
    const withEvidence = {
      ...output,
      decisions: output.decisions?.map(decision => ({
        basis: decision.relevant ? "description" : "none",
        evidenceId: decision.relevant
          ? input.postings.find((posting: { id: string }) => posting.id === decision.id)?.excerpts[0]?.id ?? "Unknown"
          : null,
        ...decision,
      })),
    };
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
            content: JSON.stringify(withEvidence),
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
  { basis: "description", evidenceId: "invented" },
  { basis: "description", evidenceId: null },
  { basis: "none", evidenceId: null },
  { basis: "title", evidenceId: "123:title" },
  { basis: "description", evidenceId: "different-job:description:0" },
])("rejects an adjacent-role inclusion without supported duties: %j", async (support) => {
  const { model, transport } = fakeModel(() => ({
    decisions: [{ id: "123", relevant: true, reason: "Assumed equivalence", ...support }],
  }));
  const failure = await createFilterPostingsNode(model)({
    ...state,
    postings: [{
      ...postings[0]!,
      title: "Senior Product Analyst",
      description: "We offer financial products.",
    }],
  }).catch(error => error);
  expect(failure.name).toBe("RelevanceOutputError");
  expect(failure.issues[0].invalidEvidence[0].id).toBe("123");
  expect(transport).toHaveBeenCalledTimes(3);
});

it("allows literal title support only for a direct role and literal duties for an adjacent role", async () => {
  const items = [
    { ...postings[0]!, id: "direct", title: "Sr. Data Analyst II", description: "About our company." },
    { ...postings[0]!, id: "adjacent", title: "Clinical Analyst", description: "Resolve data discrepancies and perform data cleaning." },
  ];
  const { model } = fakeModel(() => ({
    decisions: [
      { id: "direct", relevant: true, reason: "Direct role title; no contradictory duties.", basis: "title", evidenceId: "direct:title" },
      { id: "adjacent", relevant: true, reason: "Data quality duties match.", basis: "description", evidenceId: "adjacent:description:0" },
    ],
  }));
  expect((await createFilterPostingsNode(model)({ ...state, postings: items })).relevantPostings).toEqual(items);
});

it("returns record-specific relevance feedback and accepts a corrected exclusion", async () => {
  let calls = 0;
  const { model, transport } = fakeModel(() => ({
    decisions: [{
      id: "123", relevant: calls++ === 0, reason: "Insufficient visible duties.",
      basis: "none", evidenceId: null,
    }],
  }));
  const result = await createFilterPostingsNode(model)({ ...state, postings: [postings[0]!] });
  const request = JSON.parse(String(transport.mock.calls[1]![1].body));
  expect(JSON.parse(request.messages.at(-1).content).validationFeedback.invalidEvidence).toEqual([
    { id: "123", reason: "included_posting_requires_title_or_description_evidence" },
  ]);
  expect(result.relevantPostings).toEqual([]);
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
    const { model, transport } = fakeModel(() => ({ decisions }));
    await expect(createFilterPostingsNode(model)(state)).rejects.toThrow(
      "Relevance decisions must cover every batch posting exactly once",
    );
    expect(transport).toHaveBeenCalledTimes(3);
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

it("supplies a consistent responsibilities-first rubric without inventing optional restrictions", async () => {
  const { model, transport } = fakeModel(() => ({
    decisions: [
      { id: "123", relevant: true, reason: "Data analysis duties match." },
      { id: "456", relevant: false, reason: "Sales management duties do not match." },
    ],
  }));
  await createFilterPostingsNode(model)(state);
  const body = JSON.parse(String(transport.mock.calls[0]![1].body));
  const policy = body.messages.find((message: { role: string }) => message.role === "system").content;
  expect(policy).toContain("A domain specialization alone is not a mismatch");
  expect(policy).toContain("Do not invent a seniority restriction");
  expect(policy).toContain("Explicit responsibilities override a misleading title");
  expect(policy).toContain("An adjacent title with only company boilerplate is insufficient");
  expect(policy).toContain("Do not infer role duties from an employer's products");
  expect(policy).toContain("A platform specialization alone is not a mismatch");
  expect(policy).toContain("Salesforce data, reporting, and analytics");
  expect(policy).toContain("Salesforce administration alone does not establish analytical duties");
});

it("classifies only unseen IDs and retains earlier relevant and excluded decisions", async () => {
  const newPosting = { ...postings[0]!, id: "789" };
  const { model, transport } = fakeModel((input) => {
    expect(input.postings.map((posting) => posting.id)).toEqual(["789"]);
    return { decisions: [{ id: "789", relevant: true, reason: "Matches" }] };
  });
  const previousRelevant = [postings[0]!];
  const previousExcluded = [
    { id: "456", reason: "Sales management is unrelated." },
  ];
  const result = await createFilterPostingsNode(model)({
    ...state,
    postings: [...postings, newPosting],
    relevantPostings: previousRelevant,
    excludedPostings: previousExcluded,
  });

  expect(result).toEqual({
    relevantPostings: [postings[0], newPosting],
    excludedPostings: previousExcluded,
  });
  expect(transport).toHaveBeenCalledTimes(1);
  expect(previousRelevant).toHaveLength(1);
  expect(previousExcluded).toHaveLength(1);
});

it("makes no model call when all posting IDs already have decisions", async () => {
  const { model, transport } = fakeModel(() => {
    throw new Error("Already-classified postings must not be sent again");
  });
  const previous = {
    relevantPostings: [postings[0]!],
    excludedPostings: [{ id: "456", reason: "Not relevant" }],
  };

  expect(
    await createFilterPostingsNode(model)({ ...state, ...previous }),
  ).toEqual(previous);
  expect(transport).not.toHaveBeenCalled();
});

it("captures missing IDs and resends only the missing records", async () => {
  let calls = 0;
  const reportIssue = vi.fn();
  const { model } = fakeModel((input) => {
    calls += 1;
    if (calls === 1) {
      return { decisions: [{ id: "123", relevant: true, reason: "Matches" }] };
    }
    expect(input).toMatchObject({
      validationFeedback: {
        missingIds: ["456"],
        duplicateIds: [],
        unknownIds: [],
      },
    });
    expect(input.postings.map(posting => posting.id)).toEqual(["456"]);
    return {
      decisions: [
        { id: "456", relevant: false, reason: "Unrelated role" },
      ],
    };
  });

  const result = await createFilterPostingsNode(model, reportIssue)(state);
  expect(result.relevantPostings).toEqual([postings[0]]);
  expect(result.excludedPostings).toEqual([
    { id: "456", reason: "Unrelated role" },
  ]);
  expect(calls).toBe(2);
  expect(reportIssue).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      attempt: 1,
      missingIds: ["456"],
      duplicateIds: [],
      unknownIds: [],
      decisionCount: 1,
      rawOutput: expect.any(String),
    }),
  );
});

it("locks valid decisions while repairing evidence, even if a correction tries to rewrite them", async () => {
  const sent: string[][] = [];
  const { model } = fakeModel(input => {
    sent.push(input.postings.map(posting => posting.id));
    if (sent.length === 1) return {
      decisions: [
        { id: "123", relevant: true, reason: "Matches" },
        { id: "456", relevant: true, reason: "Unproven", basis: "none", evidenceId: null },
      ],
    };
    if (sent.length === 2) return {
      decisions: [
        { id: "123", relevant: false, reason: "Attempted rewrite" },
        { id: "456", relevant: false, reason: "Unrelated sales role" },
      ],
    };
    return { decisions: [{ id: "456", relevant: false, reason: "Unrelated sales role" }] };
  });
  const result = await createFilterPostingsNode(model)(state);
  expect(sent).toEqual([["123", "456"], ["456"], ["456"]]);
  expect(result.relevantPostings).toEqual([postings[0]]);
  expect(result.excludedPostings).toEqual([{ id: "456", reason: "Unrelated sales role" }]);
});

it("accepts selection of an unchanged GIS source excerpt rather than a model-written quote", async () => {
  const description = "This role involves processing large-scale geospatial datasets, building reliable data pipelines, and ensuring the accuracy and usability of location-based data.";
  const { model, transport } = fakeModel(() => ({
    decisions: [{
      id: "123", relevant: true, reason: "Visible data quality duties.",
      basis: "description", evidenceId: "123:description:0",
    }],
  }));
  const result = await createFilterPostingsNode(model)({
    ...state, postings: [{ ...postings[0]!, title: "GIS Analyst", description }],
  });
  const body = JSON.parse(String(transport.mock.calls[0]![1].body));
  const input = JSON.parse(body.messages.at(-1).content);
  expect(input.postings[0].excerpts[0]).toEqual({ id: "123:description:0", text: description });
  expect(result.relevantPostings).toHaveLength(1);
  expect(transport).toHaveBeenCalledTimes(1);
});

it("does not duplicate ordinary provider snippets across overlapping relevance excerpts", async () => {
  const description = "Data quality analysis. " + "a".repeat(480);
  const { model, transport } = fakeModel(() => ({
    decisions: [{ id: "123", relevant: true, reason: "Visible data quality work." }],
  }));
  await createFilterPostingsNode(model)({ ...state, postings: [{ ...postings[0]!, description }] });
  const body = JSON.parse(String(transport.mock.calls[0]![1].body));
  const input = JSON.parse(body.messages.at(-1).content);
  expect(input.postings[0].excerpts).toEqual([{ id: "123:description:0", text: description }]);
  expect(input.postings[0].description).toBeUndefined();
});

it("retains rejected output and distinguishes duplicate and unknown IDs on exhaustion", async () => {
  const { model, transport } = fakeModel(() => ({
    decisions: [
      { id: "123", relevant: true, reason: "Matches" },
      { id: "123", relevant: false, reason: "Conflicting duplicate" },
      { id: "unknown", relevant: true, reason: "Invented ID" },
    ],
  }));
  const failure = await createFilterPostingsNode(model)(state).catch(
    (error) => error,
  );

  expect(failure.name).toBe("RelevanceOutputError");
  expect(failure.issues).toHaveLength(3);
  expect(failure.issues[2]).toMatchObject({
    attempt: 3,
    missingIds: ["456"],
    duplicateIds: ["123"],
    unknownIds: ["unknown"],
    decisionCount: 3,
  });
  expect(transport).toHaveBeenCalledTimes(3);
  expect(state.relevantPostings).toEqual([]);
});

it("recovers malformed structured output without silently accepting it", async () => {
  let calls = 0;
  const reportIssue = vi.fn();
  const { model } = fakeModel(() => {
    calls += 1;
    if (calls === 1) return { decisions: [{ id: "123" }] };
    return {
      decisions: postings.map((posting) => ({
        id: posting.id,
        relevant: true,
        reason: "Matches",
      })),
    };
  });

  expect(
    (await createFilterPostingsNode(model, reportIssue)(state))
      .relevantPostings,
  ).toEqual(postings);
  expect(reportIssue.mock.calls[0][0]).toMatchObject({ invalidSchema: true });
  expect(calls).toBe(2);
});

it("does not repeat a valid earlier batch while repairing the next one", async () => {
  const batches: string[][] = [];
  const { model } = fakeModel((input) => {
    batches.push(input.postings.map((posting) => posting.id));
    return {
      decisions:
        batches.length === 2
          ? []
          : input.postings.map((posting) => ({
              id: posting.id,
              relevant: true,
              reason: "Matches",
            })),
    };
  });
  const many = Array.from({ length: 26 }, (_, index) => ({
    ...postings[0]!,
    id: String(index),
  }));
  const result = await createFilterPostingsNode(model)({
    ...state,
    postings: many,
  });

  expect(result.relevantPostings).toHaveLength(26);
  expect(batches.map((batch) => batch.length)).toEqual([25, 1, 1]);
  expect(batches[1]).toEqual(["25"]);
  expect(batches[2]).toEqual(["25"]);
});
