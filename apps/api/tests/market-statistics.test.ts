import { expect, it } from "vitest";
import { summarizeMarket } from "../src/agent/market-statistics.js";
import { normalizePostings } from "../src/jobs/normalize-postings.js";
import type { JobPosting } from "../src/jobs/posting-schema.js";

const asOf = new Date("2026-12-12T12:00:00Z");
const base = normalizePostings(
  [
    {
      id: "base",
      title: "Data Analyst",
      description: "SQL",
      created: asOf.toISOString(),
    },
  ],
  "in",
)[0]!;
const job = (id: string, overrides: Partial<JobPosting> = {}): JobPosting => ({
  ...base,
  id,
  ...overrides,
});

it("groups employer names conservatively and records unknown employers", () => {
  const result = summarizeMarket(
    [
      job("one", { employer: " Acme  Labs " }),
      job("two", { employer: "ACME LABS" }),
      job("three", { employer: "Acme Europe" }),
      job("four", { employer: null }),
    ],
    asOf,
  );
  expect(result.sampleSize).toBe(4);
  expect(result.employers).toEqual({
    knownPostingCount: 3,
    unknownPostingCount: 1,
    distinctEmployerCount: 2,
    top: [
      { name: "Acme Labs", postingCount: 2, postingIds: ["one", "two"] },
      { name: "Acme Europe", postingCount: 1, postingIds: ["three"] },
    ],
  });
});

it("uses inclusive rolling UTC recency windows and excludes invalid/future dates", () => {
  const result = summarizeMarket(
    [
      job("now"),
      job("seven", { postedAt: "2026-12-05T12:00:00Z" }),
      job("thirty", { postedAt: "2026-11-12T12:00:00Z" }),
      job("older", { postedAt: "2026-11-12T11:59:59Z" }),
      job("future", { postedAt: "2026-12-13T00:00:00Z" }),
      job("invalid", { postedAt: "2026-02-30" }),
    ],
    asOf,
  );
  expect(result.asOf).toBe(asOf.toISOString());
  expect(result.recency).toEqual({
    last7Days: 2,
    last30Days: 3,
    olderThan30Days: 1,
    invalidDateCount: 1,
    futureDateCount: 1,
  });
});

it("calculates median and interpolated quartiles from comparable non-predicted pay", () => {
  const jobs = [10000, 20000, 30000, 40000].map((value, index) =>
    job(String(index), {
      salaryMin: value - 1000,
      salaryMax: value + 1000,
      salaryIsPredicted: false,
      salaryCurrency: "USD",
      salaryPeriod: "annual",
    }),
  );
  const result = summarizeMarket(jobs, asOf);
  expect(result.salaries).toMatchObject({
    disclosedPostingCount: 4,
    disclosurePercentage: 100,
    comparablePostingCount: 4,
    groups: [
      {
        currency: "USD",
        period: "annual",
        postingCount: 4,
        singleBoundCount: 0,
        median: 25000,
        q1: 17500,
        q3: 32500,
        postingIds: ["0", "1", "2", "3"],
      },
    ],
  });
});

it("never mixes currencies or pay periods and records single-bound samples", () => {
  const result = summarizeMarket(
    [
      job("annual", {
        salaryMin: 100000,
        salaryIsPredicted: false,
        salaryCurrency: "USD",
        salaryPeriod: "annual",
      }),
      job("hourly", {
        salaryMax: 50,
        salaryIsPredicted: false,
        salaryCurrency: "USD",
        salaryPeriod: "hourly",
      }),
      job("monthly", {
        salaryMin: 5000,
        salaryMax: 5000,
        salaryIsPredicted: false,
        salaryCurrency: "USD",
        salaryPeriod: "monthly",
      }),
      job("other-currency", {
        salaryMin: 80000,
        salaryIsPredicted: false,
        salaryCurrency: "EUR",
        salaryPeriod: "annual",
      }),
    ],
    asOf,
  );
  expect(
    result.salaries.groups.map((group) => [
      group.currency,
      group.period,
      group.median,
    ]),
  ).toEqual([
    ["EUR", "annual", 80000],
    ["USD", "annual", 100000],
    ["USD", "hourly", 50],
    ["USD", "monthly", 5000],
  ]);
  expect(
    result.salaries.groups.find((group) => group.period === "hourly")
      ?.singleBoundCount,
  ).toBe(1);
});

it("discloses missing/estimated/unusable salary evidence without inventing a median", () => {
  const result = summarizeMarket(
    [
      job("missing"),
      job("predicted", { salaryMin: 50000, salaryIsPredicted: true }),
      job("unknown-source", { salaryMin: 50000 }),
      job("unknown-units", { salaryMin: 50000, salaryIsPredicted: false }),
      job("inverted", {
        salaryMin: 70000,
        salaryMax: 50000,
        salaryIsPredicted: false,
      }),
      job("zero", { salaryMin: 0, salaryIsPredicted: false }),
    ],
    asOf,
  );
  expect(result.salaries).toEqual({
    disclosedPostingCount: 1,
    disclosurePercentage: 16.67,
    comparablePostingCount: 0,
    excluded: {
      missingBounds: 1,
      predicted: 1,
      unknownPrediction: 1,
      unknownContext: 1,
      invalidBounds: 2,
    },
    groups: [],
  });
});

it("returns an honest empty summary when no relevant jobs exist", () => {
  const result = summarizeMarket([], asOf);
  expect(result.sampleSize).toBe(0);
  expect(result.employers.top).toEqual([]);
  expect(result.salaries.disclosurePercentage).toBe(0);
  expect(result.salaries.groups).toEqual([]);
});

it("rejects duplicate posting IDs rather than inflating counts", () => {
  expect(() => summarizeMarket([job("one"), job("one")], asOf)).toThrow(
    "Market statistics require unique posting IDs",
  );
});

it("rejects an invalid observation time", () => {
  expect(() => summarizeMarket([], new Date("invalid"))).toThrow(
    "Invalid statistics observation time",
  );
});
