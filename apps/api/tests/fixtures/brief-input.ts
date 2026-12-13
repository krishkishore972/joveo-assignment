import { aggregateSkills } from "../../src/agent/aggregate-skills.js";
import { summarizeMarket } from "../../src/agent/market-statistics.js";
import { normalizePostings } from "../../src/jobs/normalize-postings.js";

export function briefInput(count = 2) {
  const postings = normalizePostings(Array.from({ length: count }, (_, index) => ({
    id: `job-${index}`,
    title: "Data Analyst",
    description: "SQL and Excel",
    created: "2026-12-12T10:00:00Z",
    redirect_url: `https://example.com/job/${index}`,
    company: { display_name: "Acme" },
  })), "in");
  const postingSkills = postings.map(posting => ({
    id: posting.id, skills: [{ name: "SQL", evidence: "SQL" }],
  }));
  return {
    request: { role: "Data Analyst", location: "Bangalore" },
    clarificationHistory: [],
    searchPlan: {
      country: "in" as const, titleVariants: ["Data Analyst", "BI Analyst"],
      location: "Bangalore", postedWithinDays: 30, targetPostings: 100,
    },
    postings,
    relevantPostings: postings,
    excludedPostings: [],
    skillFrequencies: aggregateSkills(postingSkills, postings.map(posting => posting.id)),
    skillInputTruncatedIds: [],
    marketStats: summarizeMarket(postings, new Date("2026-12-12T12:00:00Z")),
    searchProgress: {
      lastSearch: {
        country: "in" as const, query: "Data Analyst", location: "Bangalore",
        page: 1, resultsPerPage: 50, maxDaysOld: 30,
      },
      searchAttempts: 1, broadeningAttempts: 0, triedQueries: ["Data Analyst"],
    },
    searchDecision: {
      action: "analyse" as const,
      reason: "searches_exhausted" as const,
      targetMet: count >= 100,
      nextPage: null,
    },
    maxSearchCalls: 2,
    searchError: null,
  };
}
