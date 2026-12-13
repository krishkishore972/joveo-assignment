import { expect, it } from "vitest";
import { aggregateSkills } from "../src/agent/aggregate-skills.js";

it("merges known aliases and counts each posting only once per canonical skill", () => {
  const extracted = [
    {
      id: "one",
      skills: [
        { name: "SQL", evidence: "SQL" },
        {
          name: "Structured Query Language",
          evidence: "Structured Query Language",
        },
        { name: "PowerBI", evidence: "PowerBI" },
      ],
    },
    {
      id: "two",
      skills: [
        { name: "sql", evidence: "sql" },
        { name: "Microsoft Power BI", evidence: "Microsoft Power BI" },
      ],
    },
    { id: "three", skills: [] },
  ];
  const original = structuredClone(extracted);
  expect(aggregateSkills(extracted, ["one", "two", "three"])).toEqual([
    {
      name: "Power BI",
      postingCount: 2,
      postingPercentage: 66.67,
      postingIds: ["one", "two"],
    },
    {
      name: "SQL",
      postingCount: 2,
      postingPercentage: 66.67,
      postingIds: ["one", "two"],
    },
  ]);
  expect(extracted).toEqual(original);
});

it("includes postings without visible skills in the denominator", () => {
  expect(
    aggregateSkills(
      [
        { id: "one", skills: [{ name: "MS Excel", evidence: "MS Excel" }] },
        { id: "two", skills: [] },
      ],
      ["one", "two"],
    ),
  ).toEqual([
    {
      name: "Excel",
      postingCount: 1,
      postingPercentage: 50,
      postingIds: ["one"],
    },
  ]);
});

it("normalizes unknown names conservatively and does not conflate distinct technologies", () => {
  const result = aggregateSkills(
    [
      {
        id: "one",
        skills: [
          " SQL ",
          "Postgres",
          "MySQL",
          "C",
          "C++",
          "C#",
          "Custom  Tool",
          "custom tool",
        ].map((name) => ({ name, evidence: name })),
      },
    ],
    ["one", "one"],
  );
  expect(result.map((row) => row.name)).toEqual([
    "C",
    "C#",
    "C++",
    "custom tool",
    "MySQL",
    "PostgreSQL",
    "SQL",
  ]);
  expect(
    result.every(
      (row) => row.postingCount === 1 && row.postingPercentage === 100,
    ),
  ).toBe(true);
});

it("sorts descending by posting count, then consistently by canonical name", () => {
  const result = aggregateSkills(
    [
      {
        id: "z",
        skills: [
          { name: "Python", evidence: "Python" },
          { name: "Excel", evidence: "Excel" },
        ],
      },
      { id: "a", skills: [{ name: "Python", evidence: "Python" }] },
    ],
    ["z", "a"],
  );
  expect(result).toEqual([
    {
      name: "Python",
      postingCount: 2,
      postingPercentage: 100,
      postingIds: ["a", "z"],
    },
    {
      name: "Excel",
      postingCount: 1,
      postingPercentage: 50,
      postingIds: ["z"],
    },
  ]);
});

it.each([
  { extracted: [], ids: [] },
  { extracted: [{ id: "one", skills: [] }], ids: ["one"] },
])(
  "returns no skill rows when there is no skill evidence: %j",
  ({ extracted, ids }) => {
    expect(aggregateSkills(extracted, ids)).toEqual([]);
  },
);

it.each([
  { extracted: [], ids: ["one"] },
  { extracted: [{ id: "unknown", skills: [] }], ids: ["one"] },
  {
    extracted: [
      { id: "one", skills: [] },
      { id: "one", skills: [] },
    ],
    ids: ["one"],
  },
])(
  "rejects incomplete or mismatched extraction coverage: %j",
  ({ extracted, ids }) => {
    expect(() => aggregateSkills(extracted, ids)).toThrow(
      "Skill extraction must cover every relevant posting exactly once",
    );
  },
);
