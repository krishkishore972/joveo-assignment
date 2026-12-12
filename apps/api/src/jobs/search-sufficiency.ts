import { z } from "zod";
import { adzunaSearchInputSchema } from "./adzuna-schemas.js";

export const searchProgressSchema = z.strictObject({
  lastSearch: adzunaSearchInputSchema.nullable().default(null),
  searchAttempts: z.number().int().min(0).max(4).default(0),
  broadeningAttempts: z.number().int().min(0).max(2).default(0),
});

export const searchDecisionSchema = z.strictObject({
  action: z.enum(["analyse", "fetch_next_page", "broaden_search"]),
  reason: z.enum([
    "target_reached",
    "call_budget_reached",
    "more_pages_available",
    "current_search_exhausted",
    "searches_exhausted",
  ]),
  targetMet: z.boolean(),
  nextPage: z.number().int().positive().nullable(),
});

export type SearchDecision = z.infer<typeof searchDecisionSchema>;

type SufficiencyInput = {
  relevantCount: number;
  targetPostings: number;
  page: number;
  resultsPerPage: number;
  returnedPostings: number;
  providerMatchCount: number | undefined;
  searchAttempts: number;
  broadeningAttempts: number;
};

export function decideNextSearch(input: SufficiencyInput): SearchDecision {
  if (input.relevantCount >= input.targetPostings) {
    return {
      action: "analyse",
      reason: "target_reached",
      targetMet: true,
      nextPage: null,
    };
  }
  if (input.searchAttempts >= 4) {
    return {
      action: "analyse",
      reason: "call_budget_reached",
      targetMet: false,
      nextPage: null,
    };
  }

  // Page metadata is for the current query, not cumulative or overlapping searches.
  const morePages =
    input.returnedPostings > 0 &&
    (input.providerMatchCount === undefined
      ? input.returnedPostings === input.resultsPerPage
      : input.providerMatchCount > input.page * input.resultsPerPage);
  if (morePages) {
    return {
      action: "fetch_next_page",
      reason: "more_pages_available",
      targetMet: false,
      nextPage: input.page + 1,
    };
  }
  if (input.broadeningAttempts < 2) {
    return {
      action: "broaden_search",
      reason: "current_search_exhausted",
      targetMet: false,
      nextPage: null,
    };
  }
  return {
    action: "analyse",
    reason: "searches_exhausted",
    targetMet: false,
    nextPage: null,
  };
}
