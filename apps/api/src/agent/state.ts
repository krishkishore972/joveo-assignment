import { StateSchema } from "@langchain/langgraph";
import { z } from "zod";
import { hiringRequestSchema, searchPlanSchema } from "./schemas.js";
import { postingSkillsSchema, skillFrequencySchema } from "./skill-schemas.js";
import { marketStatisticsSchema } from "./market-schemas.js";
import { marketBriefSchema } from "./brief-schema.js";
import { adzunaSearchResponseSchema } from "../jobs/adzuna-schemas.js";
import { jobPostingSchema } from "../jobs/posting-schema.js";
import {
  searchDecisionSchema,
  searchProgressSchema,
  searchCallBudgetSchema,
} from "../jobs/search-sufficiency.js";

export const ScoutState = new StateSchema({
  request: hiringRequestSchema,
  clarity: z
    .enum(["unchecked", "clear", "needs_clarification"])
    .default("unchecked"),
  questions: z
    .array(z.string().trim().min(1))
    .max(3)
    .default(() => []),
  clarificationHistory: z
    .array(
      z.object({
        questions: z.array(z.string().trim().min(1)).min(1).max(3),
        answer: z.string().trim().min(1),
      }),
    )
    .default(() => []),
  clarificationAttempts: z.number().int().nonnegative().default(0),
  searchPlan: searchPlanSchema.nullable().default(null),
  searchResponse: adzunaSearchResponseSchema.nullable().default(null),
  searchProgress: searchProgressSchema.default(() => ({
    lastSearch: null,
    searchAttempts: 0,
    broadeningAttempts: 0,
    triedQueries: [],
  })),
  searchDecision: searchDecisionSchema.nullable().default(null),
  maxSearchCalls: searchCallBudgetSchema.default(4),
  searchError: z
    .object({
      code: z.enum([
        "HTTP_ERROR",
        "NETWORK_ERROR",
        "TIMEOUT",
        "INVALID_RESPONSE",
      ]),
      status: z.number().int().min(100).max(599).nullable(),
    })
    .nullable()
    .default(null),
  postings: z.array(jobPostingSchema).default(() => []),
  relevantPostings: z.array(jobPostingSchema).default(() => []),
  postingSkills: z.array(postingSkillsSchema).default(() => []),
  skillFrequencies: z.array(skillFrequencySchema).default(() => []),
  skillInputTruncatedIds: z.array(z.string().min(1)).default(() => []),
  marketStats: marketStatisticsSchema.nullable().default(null),
  brief: marketBriefSchema.nullable().default(null),
  excludedPostings: z
    .array(
      z.object({
        id: z.string().min(1),
        reason: z.string().trim().min(1).max(300),
      }),
    )
    .default(() => []),
});

export type ScoutStateData = typeof ScoutState.State;
