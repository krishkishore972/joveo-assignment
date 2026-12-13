import { expect, it } from "vitest";
import { buildBrief } from "../src/agent/build-brief.js";
import { summarizeMarket } from "../src/agent/market-statistics.js";
import { briefInput } from "./fixtures/brief-input.js";

it("uses computed evidence for counts, skills, recommendations, and run notes", () => {
  const state = briefInput();
  const brief = buildBrief(state);
  expect(brief.statistics).toEqual(state.marketStats);
  expect(brief.skills).toEqual(state.skillFrequencies);
  expect(brief.insights.map(item => item.postingCount)).toEqual([2, 0, 2]);
  expect(brief.insights.every(item => item.confidence === "Low")).toBe(true);
  expect(brief.recommendations).toEqual({
    suggestedTitle: "Data Analyst", salaryBand: null, topSkills: ["SQL"],
  });
  expect(brief.runNotes).toMatchObject({
    postingsAnalysed: 2, postingsRetrieved: 2, targetMet: false, searchAttempts: 1,
  });
  expect(brief.hiringOutlook.label).toBe("Competitive");
  expect(brief.hiringOutlook.reason).toContain("Insufficient");
});

it("produces an honest brief with no relevant postings", () => {
  const brief = buildBrief(briefInput(0));
  expect(brief.sources).toEqual([]);
  expect(brief.recommendations.salaryBand).toBeNull();
  expect(brief.recommendations.topSkills).toEqual([]);
  expect(brief.insights.every(item => item.postingCount === 0 && item.confidence === "Low")).toBe(true);
  expect(brief.summary).toHaveLength(2);
});

it("recommends only a verified comparable group's middle half", () => {
  const state = briefInput(5);
  const paid = state.relevantPostings.map((posting, index) => ({
    ...posting,
    salaryMin: 10000 * (index + 1),
    salaryMax: 10000 * (index + 2),
    salaryIsPredicted: false,
    salaryCurrency: "USD",
    salaryPeriod: "annual" as const,
  }));
  const statistics = summarizeMarket(paid, new Date(state.marketStats.asOf));
  const brief = buildBrief({ ...state, postings: paid, relevantPostings: paid, marketStats: statistics });
  expect(brief.recommendations.salaryBand).toMatchObject({
    currency: "USD", period: "annual", min: 25000, max: 45000, postingCount: 5,
  });
  const differentCurrency = buildBrief({
    ...state,
    request: { ...state.request, currency: "EUR" },
    postings: paid, relevantPostings: paid, marketStats: statistics,
  });
  expect(differentCurrency.recommendations.salaryBand).toBeNull();
});

it("omits unsafe source links while retaining IDs and an explicit limitation", () => {
  const state = briefInput();
  const relevantPostings = state.relevantPostings.map(posting => ({
    ...posting, sourceUrl: "javascript:alert(1)",
  }));
  const brief = buildBrief({ ...state, relevantPostings });
  expect(brief.sources.every(source => source.url === null)).toBe(true);
  expect(brief.runNotes.limitations.some(note => note.includes("source URLs"))).toBe(true);
});

it("requires completed, consistent analysis before generating the brief", () => {
  expect(() => buildBrief({ ...briefInput(), marketStats: null })).toThrow();
  expect(() => buildBrief({ ...briefInput(), searchDecision: null })).toThrow();
  expect(() => buildBrief({ ...briefInput(), relevantPostings: [] })).toThrow();
});
