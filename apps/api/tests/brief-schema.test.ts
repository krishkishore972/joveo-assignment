import { expect, it } from "vitest";
import { marketBriefSchema } from "../src/agent/brief-schema.js";
import { summarizeMarket } from "../src/agent/market-statistics.js";
import { aggregateSkills } from "../src/agent/aggregate-skills.js";
import { normalizePostings } from "../src/jobs/normalize-postings.js";

const postings = normalizePostings(
  ["one", "two"].map((id) => ({
    id,
    title: "Data Analyst",
    description: "SQL",
    created: "2026-12-12T10:00:00Z",
  })),
  "in",
);
const statistics = summarizeMarket(postings, new Date("2026-12-12T12:00:00Z"));
const skills = aggregateSkills(
  [
    { id: "one", skills: [{ name: "SQL", evidence: "SQL" }] },
    { id: "two", skills: [] },
  ],
  ["one", "two"],
);
const brief = {
  scope: { role: "Data Analyst", location: "Bangalore", country: "in" },
  summary: [
    "The retrieved sample covers the agreed role and location.",
    "Pay evidence is insufficient for a comparable salary estimate.",
  ],
  statistics,
  skills,
  insights: [
    {
      dimension: "demand",
      finding: "Two relevant postings were analysed.",
      confidence: "Low",
      postingCount: 2,
      postingIds: ["one", "two"],
    },
    {
      dimension: "compensation",
      finding: "No comparable salary estimate is available.",
      confidence: "Low",
      postingCount: 0,
      postingIds: [],
    },
    {
      dimension: "skills",
      finding: "SQL is explicitly mentioned in one snippet.",
      confidence: "Low",
      postingCount: 1,
      postingIds: ["one"],
    },
  ],
  recommendations: {
    suggestedTitle: "Data Analyst",
    salaryBand: null,
    topSkills: ["SQL"],
  },
  hiringOutlook: {
    label: "Competitive",
    reason:
      "A conservative placeholder; the sample does not measure candidate supply.",
  },
  runNotes: {
    request: { role: "Data Analyst", location: "Bangalore" },
    clarificationHistory: [],
    postingsRetrieved: 2,
    postingsAnalysed: 2,
    postingsExcluded: 0,
    targetPostings: 100,
    targetMet: false,
    searchAttempts: 1,
    broadeningAttempts: 0,
    maxSearchCalls: 2,
    stopReason: "searches_exhausted",
    assumptions: [
      "The outlook is a demand-based heuristic, not a talent-supply measurement.",
    ],
    limitations: ["The sample is sparse and descriptions are snippets."],
    attribution: "The Adzuna API",
  },
  sources: [
    { id: "one", title: "Data Analyst", url: "https://example.com/job/one" },
    { id: "two", title: "Data Analyst", url: null },
  ],
};

it("accepts a complete sparse brief without inventing a salary band", () => {
  expect(marketBriefSchema.parse(brief)).toEqual(brief);
});

it.each([
  { summary: ["Only one sentence."] },
  { hiringOutlook: { label: "Unknown", reason: "Not an allowed outlook." } },
  {
    hiringOutlook: [
      { label: "Competitive", reason: "One" },
      { label: "Favourable", reason: "Two" },
    ],
  },
  { insights: [{ ...brief.insights[0], confidence: "Certain" }] },
  {
    recommendations: {
      ...brief.recommendations,
      topSkills: ["Invented skill"],
    },
  },
  { runNotes: { ...brief.runNotes, postingsAnalysed: 3 } },
  { runNotes: { ...brief.runNotes, targetMet: true } },
  { runNotes: { ...brief.runNotes, searchAttempts: 3 } },
  {
    sources: [
      { ...brief.sources[0], url: "javascript:alert(1)" },
      brief.sources[1],
    ],
  },
])("rejects malformed or contradictory brief fields: %j", (override) => {
  expect(marketBriefSchema.safeParse({ ...brief, ...override }).success).toBe(
    false,
  );
});

it.each([
  { postingIds: ["one", "unknown"], postingCount: 2 },
  { postingIds: ["one", "one"], postingCount: 2 },
  { postingIds: ["one"], postingCount: 2 },
  { confidence: "High" },
])("rejects unsupported insight evidence or confidence: %j", (override) => {
  expect(
    marketBriefSchema.safeParse({
      ...brief,
      insights: [
        { ...brief.insights[0], ...override },
        ...brief.insights.slice(1),
      ],
    }).success,
  ).toBe(false);
});

it("rejects an unsupported salary band when there is no comparable salary group", () => {
  expect(
    marketBriefSchema.safeParse({
      ...brief,
      recommendations: {
        ...brief.recommendations,
        salaryBand: {
          currency: "USD",
          period: "annual",
          min: 50000,
          max: 70000,
          postingCount: 2,
          postingIds: ["one", "two"],
        },
      },
    }).success,
  ).toBe(false);
});

it("accepts an honest zero-evidence brief with empty sources and recommendations", () => {
  expect(
    marketBriefSchema.safeParse({
      ...brief,
      statistics: summarizeMarket([], new Date("2026-12-12T12:00:00Z")),
      skills: [],
      summary: [
        "No relevant postings were found.",
        "No pay or skill recommendations are supported.",
      ],
      insights: brief.insights.map((insight) => ({
        ...insight,
        finding: "No supporting postings are available.",
        postingCount: 0,
        postingIds: [],
      })),
      recommendations: { ...brief.recommendations, topSkills: [] },
      runNotes: {
        ...brief.runNotes,
        postingsRetrieved: 0,
        postingsAnalysed: 0,
      },
      sources: [],
    }).success,
  ).toBe(true);
});

it("accepts a salary recommendation supported by a comparable group", () => {
  const paid = Array.from({ length: 5 }, (_, index) => ({
    ...postings[0]!,
    id: String(index),
    salaryMin: (index + 1) * 10000,
    salaryMax: (index + 2) * 10000,
    salaryIsPredicted: false,
    salaryCurrency: "USD",
    salaryPeriod: "annual" as const,
  }));
  const paidStats = summarizeMarket(paid, new Date("2026-12-12T12:00:00Z"));
  const group = paidStats.salaries.groups[0]!;
  const paidSkills = aggregateSkills(
    paid.map((posting) => ({
      id: posting.id,
      skills: [{ name: "SQL", evidence: "SQL" }],
    })),
    paid.map((posting) => posting.id),
  );

  expect(
    marketBriefSchema.safeParse({
      ...brief,
      summary: [
        "The sample includes comparable pay evidence.",
        "The salary recommendation uses the observed middle range.",
      ],
      statistics: paidStats,
      skills: paidSkills,
      insights: brief.insights.map((insight) => ({
        ...insight,
        finding: "The finding is based on the supplied posting evidence.",
        postingCount: 5,
        postingIds: group.postingIds,
      })),
      recommendations: {
        ...brief.recommendations,
        salaryBand: {
          currency: group.currency,
          period: group.period,
          min: group.q1,
          max: group.q3,
          postingCount: 5,
          postingIds: group.postingIds,
        },
      },
      runNotes: {
        ...brief.runNotes,
        postingsRetrieved: 5,
        postingsAnalysed: 5,
      },
      sources: paid.map((posting) => ({
        id: posting.id,
        title: posting.title,
        url: null,
      })),
    }).success,
  ).toBe(true);
});
