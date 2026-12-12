import { z } from "zod";
import { adzunaSearchInputSchema } from "../jobs/adzuna-schemas.js";

export const hiringRequestSchema = z.strictObject({
  role: z.string().trim().min(1).max(120),
  location: z.string().trim().min(1).max(160),
  seniority: z.string().trim().min(1).max(80).optional(),
  workArrangement: z.enum(["remote", "hybrid", "onsite"]).optional(),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/)
    .optional(),
});

export type HiringRequest = z.infer<typeof hiringRequestSchema>;

export const clarificationAnswerSchema = z.string().trim().min(1).max(2000);

export const resumeRequestSchema = z.strictObject({
  answer: clarificationAnswerSchema,
});

export const searchPlanSchema = z.strictObject({
  country: adzunaSearchInputSchema.shape.country,
  titleVariants: z.array(z.string().trim().min(1).max(120)).min(1).max(4),
  location: z.string().trim().min(1).max(160),
  postedWithinDays: z.number().int().min(1).max(90),
  targetPostings: z.number().int().min(1).max(500),
});

export type SearchPlan = z.infer<typeof searchPlanSchema>;
