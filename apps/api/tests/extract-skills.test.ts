import { ChatGroq } from "@langchain/groq";
import { expect, it, vi } from "vitest";
import { createExtractSkillsNode } from "../src/agent/nodes/extract-skills.js";
import { normalizePostings } from "../src/jobs/normalize-postings.js";
import type { SourceExcerpt } from "../src/agent/source-excerpts.js";

const postings = normalizePostings(
  [
    {
      id: "123",
      title: "Data Analyst",
      description: "Write SQL queries and build Power BI dashboards.",
      created: "2026-12-12",
    },
  ],
  "in",
);

function fakeModel(extract: (postings: Array<{ id: string; title: string; excerpts: SourceExcerpt[] }>) => unknown) {
  const transport = vi.fn(async (_url: unknown, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    const input = JSON.parse(body.messages.at(-1).content);
    return Response.json({
      id: "skills-test",
      object: "chat.completion",
      created: 0,
      model: "openai/gpt-oss-120b",
      choices: [
        {
          index: 0,
          finish_reason: "stop",
          message: {
            role: "assistant",
            content: JSON.stringify(extract(input.postings)),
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

it("retains evidence and deduplicates skill names within a posting", async () => {
  const { model } = fakeModel(() => ({
    postings: [
      {
        id: "123",
        skills: [
          { name: "SQL", evidenceId: "123:description:0" },
          { name: "sql", evidenceId: "123:description:0" },
          { name: "Power BI", evidenceId: "123:description:0" },
        ],
      },
    ],
  }));
  expect(
    await createExtractSkillsNode(model)({ relevantPostings: postings }),
  ).toEqual({
    postingSkills: [
      {
        id: "123",
        skills: [
          { name: "SQL", evidence: postings[0]!.description },
          { name: "Power BI", evidence: postings[0]!.description },
        ],
      },
    ],
    skillInputTruncatedIds: [],
  });
});

it("processes 201 postings in batches of at most five", async () => {
  const sizes: number[] = [];
  const { model, transport } = fakeModel((input) => {
    sizes.push(input.length);
    return {
      postings: input.map((posting) => ({ id: posting.id, skills: [] })),
    };
  });
  const many = Array.from({ length: 201 }, (_, index) => ({
    ...postings[0]!,
    id: String(index),
  }));
  const result = await createExtractSkillsNode(model)({
    relevantPostings: many,
  });
  expect(result.postingSkills).toHaveLength(201);
  expect(sizes).toEqual([...Array(40).fill(5), 1]);
  expect(transport).toHaveBeenCalledTimes(41);
});

it("skips the model when no relevant postings are available", async () => {
  const { model, transport } = fakeModel(() => ({ postings: [] }));
  expect(
    await createExtractSkillsNode(model)({ relevantPostings: [] }),
  ).toEqual({
    postingSkills: [],
    skillInputTruncatedIds: [],
  });
  expect(transport).not.toHaveBeenCalled();
});

it("asks for named work platforms and full-list coverage before using an empty result", async () => {
  const { model, transport } = fakeModel(() => ({
    postings: [{
      id: "123",
      skills: [{ name: "Salesforce", evidenceId: "123:description:0" }],
    }],
  }));
  const result = await createExtractSkillsNode(model)({
    relevantPostings: [{
      ...postings[0]!,
      title: "Salesforce Data & Reporting Analyst",
      description: "This role is responsible for the end-to-end delivery of Salesforce data, reporting, and analytics.",
    }],
  });
  expect(result.postingSkills[0]?.skills[0]?.name).toBe("Salesforce");
  const body = JSON.parse(String(transport.mock.calls[0]![1].body));
  const policy = body.messages.find((message: { role: string }) => message.role === "system").content;
  expect(policy).toContain("Platforms used in stated responsibilities count as skills");
  expect(policy).toContain("Scan the entire supplied snippet");
  expect(policy).toContain("Prioritize named tools, languages, and platforms");
  expect(policy).toContain("Company products, benefits, and employer marketing are not skill requirements");
});

it("does not infer a skill from the title when the description has no supporting mention", async () => {
  const { model, transport } = fakeModel(() => ({
    postings: [{
      id: "123",
      skills: [{ name: "Salesforce", evidenceId: "123:title" }],
    }],
  }));
  await expect(createExtractSkillsNode(model)({
    relevantPostings: [{
      ...postings[0]!,
      title: "Salesforce Data & Reporting Analyst",
      description: "We provide inclusive benefits and opportunities.",
    }],
  })).rejects.toThrow("Invalid skill extraction");
  expect(transport).toHaveBeenCalledTimes(3);
});

it.each([
  { postings: [] },
  { postings: [{ id: "unknown", skills: [] }] },
  {
    postings: [
      { id: "123", skills: [] },
      { id: "123", skills: [] },
    ],
  },
  {
    postings: [
      { id: "123", skills: [{ name: "Python", evidenceId: "invented" }] },
    ],
  },
  {
    postings: [
      { id: "123", skills: [{ name: "Python", evidenceId: "123:description:0" }] },
    ],
  },
  {
    postings: [
      { id: "123", skills: [{ name: "R", evidenceId: "123:description:0" }] },
    ],
  },
  { postings: [{ id: "123", skills: [{ name: "SQL" }] }] },
  { postings: [{ id: "123", skills: [{ name: "SQL", evidenceId: "other:description:0" }] }] },
  { postings: [{ id: "123", skills: [{ name: "SQL", evidence: "Write SQL queries" }] }] },
])(
  "rejects invalid coverage or unsupported skills after bounded correction: %j",
  async (output) => {
    const { model, transport } = fakeModel(() => output);
    await expect(
      createExtractSkillsNode(model)({ relevantPostings: postings }),
    ).rejects.toThrow("Invalid skill extraction");
    expect(transport).toHaveBeenCalledTimes(3);
  },
);

it("repairs an invalid response without accepting unsupported evidence", async () => {
  let calls = 0;
  const { model } = fakeModel((input) => {
    calls += 1;
    return {
      postings:
        calls === 1
          ? []
          : input.map((posting) => ({
              id: posting.id,
              skills: [{ name: "SQL", evidenceId: posting.excerpts[0]!.id }],
            })),
    };
  });
  const result = await createExtractSkillsNode(model)({
    relevantPostings: postings,
  });
  expect(calls).toBe(2);
  expect(result.postingSkills[0]?.skills[0]?.name).toBe("SQL");
});

it("bounds description text and records the truncation", async () => {
  const { model } = fakeModel((input) => {
    expect(input[0]?.excerpts.every(excerpt => excerpt.text.length <= 160)).toBe(true);
    expect(input[0]?.excerpts.at(-1)?.text).toHaveLength(120);
    expect(input[0]?.excerpts.at(-1)?.id).toBe("123:description:880");
    return { postings: [{ id: "123", skills: [] }] };
  });
  const result = await createExtractSkillsNode(model)({
    relevantPostings: [{ ...postings[0]!, description: "a".repeat(5000) }],
  });
  expect(result.skillInputTruncatedIds).toEqual(["123"]);
});

it("checks evidence against the supplied prefix, not unseen description text", async () => {
  const { model, transport } = fakeModel(() => ({
    postings: [
      { id: "123", skills: [{ name: "SQL", evidenceId: "123:description:1000" }] },
    ],
  }));
  await expect(
    createExtractSkillsNode(model)({
      relevantPostings: [
        { ...postings[0]!, description: "a".repeat(1000) + "SQL queries" },
      ],
    }),
  ).rejects.toThrow("Invalid skill extraction");
  expect(transport).toHaveBeenCalledTimes(3);
});

it("supports explicitly written skill names containing punctuation", async () => {
  const { model } = fakeModel(() => ({
    postings: [
      {
        id: "123",
        skills: [
          { name: "C++", evidenceId: "123:description:0" },
          { name: ".NET", evidenceId: "123:description:0" },
        ],
      },
    ],
  }));
  const result = await createExtractSkillsNode(model)({
    relevantPostings: [
      { ...postings[0]!, description: "Experience with C++ and .NET." },
    ],
  });
  expect(result.postingSkills[0]?.skills.map((skill) => skill.name)).toEqual([
    "C++",
    ".NET",
  ]);
});

it("identifies invalid source selections and skill names, then resolves exact original text", async () => {
  let calls = 0;
  const { model, transport } = fakeModel(() => ({
    postings: [{
      id: "123",
      skills: calls++ === 0 ? [
        { name: "SQL", evidenceId: "invented" },
        { name: "End-to-End Testing", evidenceId: "123:description:0" },
      ] : [
        { name: "SQL", evidenceId: "123:description:0" },
        { name: "End-to-End (E2E) Testing", evidenceId: "123:description:0" },
      ],
    }],
  }));
  const result = await createExtractSkillsNode(model)({
    relevantPostings: [{
      ...postings[0]!,
      description: "Requires SQL-based testing and End-to-End (E2E) Testing.",
    }],
  });
  expect(transport).toHaveBeenCalledTimes(2);
  const correction = JSON.parse(String(transport.mock.calls[1]![1].body));
  const feedback = JSON.parse(correction.messages.at(-1).content).validationFeedback;
  expect(feedback.invalidRecords).toEqual([
    { id: "123", skill: "SQL", problems: ["unknown_description_excerpt"] },
    {
      id: "123",
      skill: "End-to-End Testing",
      problems: ["skill_name_not_in_quote"],
      selectedText: "Requires SQL-based testing and End-to-End (E2E) Testing.",
    },
  ]);
  expect(result.postingSkills[0]?.skills[0]?.evidence).toBe("Requires SQL-based testing and End-to-End (E2E) Testing.");
});

it("shows the rejected excerpt text when a skill sits just before a chunk boundary", async () => {
  const description = `${".".repeat(157)}Data Analytics ${".".repeat(200)}`;
  let calls = 0;
  const { model, transport } = fakeModel(() => ({
    postings: [{
      id: "123",
      skills: [{
        name: "Data Analytics",
        evidenceId: calls++ === 0 ? "123:description:160" : "123:description:80",
      }],
    }],
  }));
  const result = await createExtractSkillsNode(model)({
    relevantPostings: [{ ...postings[0]!, description }],
  });
  const correction = JSON.parse(String(transport.mock.calls[1]![1].body));
  expect(JSON.parse(correction.messages.at(-1).content).validationFeedback.invalidRecords)
    .toEqual([{
      id: "123",
      skill: "Data Analytics",
      problems: ["skill_name_not_in_quote"],
      selectedText: description.slice(160, 320),
    }]);
  expect(result.postingSkills[0]?.skills[0]?.evidence).toBe(description.slice(80, 240));
});

it("identifies missing and unknown posting IDs in skill correction feedback", async () => {
  let calls = 0;
  const { model, transport } = fakeModel(() => ({
    postings: [{ id: calls++ === 0 ? "invented" : "123", skills: [] }],
  }));
  await createExtractSkillsNode(model)({ relevantPostings: postings });
  const correction = JSON.parse(String(transport.mock.calls[1]![1].body));
  expect(JSON.parse(correction.messages.at(-1).content).validationFeedback.invalidRecords).toEqual([
    { id: "123", skill: null, problems: ["missing_posting"] },
    { id: "invented", skill: null, problems: ["unknown_posting"] },
  ]);
});

it("resends only postings with invalid skills and preserves valid records in input order", async () => {
  const sent: string[][] = [];
  const { model } = fakeModel(input => {
    sent.push(input.map(posting => posting.id));
    return {
      postings: sent.length === 1 ? [
        { id: "456", skills: [{ name: "SQL", evidenceId: "invented" }] },
        { id: "123", skills: [{ name: "SQL", evidenceId: "123:description:0" }] },
      ] : [
        { id: "456", skills: [{ name: "Power BI", evidenceId: "456:description:0" }] },
      ],
    };
  });
  const result = await createExtractSkillsNode(model)({
    relevantPostings: [postings[0]!, { ...postings[0]!, id: "456" }],
  });
  expect(sent).toEqual([["123", "456"], ["456"]]);
  expect(result.postingSkills).toEqual([
    { id: "123", skills: [{ name: "SQL", evidence: postings[0]!.description }] },
    { id: "456", skills: [{ name: "Power BI", evidence: postings[0]!.description }] },
  ]);
});
