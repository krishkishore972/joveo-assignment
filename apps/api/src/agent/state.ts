import { StateSchema } from "@langchain/langgraph";
import { z } from "zod";
import { hiringRequestSchema, searchPlanSchema } from "./schemas.js";

export const ScoutState = new StateSchema({
  request: hiringRequestSchema,
  clarity: z.enum(["unchecked", "clear", "needs_clarification"]).default("unchecked"),
  questions: z.array(z.string().trim().min(1)).max(3).default(() => []),
  clarificationHistory: z.array(z.object({
    questions: z.array(z.string().trim().min(1)).min(1).max(3),
    answer: z.string().trim().min(1),
  })).default(() => []),
  clarificationAttempts: z.number().int().nonnegative().default(0),
  searchPlan: searchPlanSchema.nullable().default(null),
});

export type ScoutStateData = typeof ScoutState.State;
