import { z } from "zod";
import { adzunaSearchInputSchema } from "./adzuna-schemas.js";

export const salaryPeriodSchema = z.enum(["annual", "monthly", "hourly"]);

export const jobPostingSchema = z.strictObject({
  source: z.literal("adzuna"),
  id: z.string().min(1),
  country: adzunaSearchInputSchema.shape.country,
  title: z.string().min(1),
  description: z.string(),
  postedAt: z.string().min(1),
  sourceUrl: z.url().nullable(),
  employer: z.string().nullable(),
  location: z.string().nullable(),
  salaryMin: z.number().nullable(),
  salaryMax: z.number().nullable(),
  salaryIsPredicted: z.boolean().nullable(),
  salaryCurrency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/)
    .nullable(),
  salaryPeriod: salaryPeriodSchema.nullable(),
});

export type JobPosting = z.infer<typeof jobPostingSchema>;
