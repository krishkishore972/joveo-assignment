import { z } from "zod";
import { salaryPeriodSchema } from "../jobs/posting-schema.js";

export const salaryGroupSchema = z.strictObject({
  currency: z.string().regex(/^[A-Z]{3}$/),
  period: salaryPeriodSchema,
  postingCount: z.number().int().positive(),
  singleBoundCount: z.number().int().nonnegative(),
  median: z.number().positive(),
  q1: z.number().positive(),
  q3: z.number().positive(),
  postingIds: z.array(z.string().min(1)).min(1),
});

export const marketStatisticsSchema = z.strictObject({
  asOf: z.iso.datetime(),
  sampleSize: z.number().int().nonnegative(),
  employers: z.strictObject({
    knownPostingCount: z.number().int().nonnegative(),
    unknownPostingCount: z.number().int().nonnegative(),
    distinctEmployerCount: z.number().int().nonnegative(),
    top: z
      .array(
        z.strictObject({
          name: z.string().min(1),
          postingCount: z.number().int().positive(),
          postingIds: z.array(z.string().min(1)).min(1),
        }),
      )
      .max(10),
  }),
  recency: z.strictObject({
    last7Days: z.number().int().nonnegative(),
    last30Days: z.number().int().nonnegative(),
    olderThan30Days: z.number().int().nonnegative(),
    invalidDateCount: z.number().int().nonnegative(),
    futureDateCount: z.number().int().nonnegative(),
  }),
  salaries: z.strictObject({
    disclosedPostingCount: z.number().int().nonnegative(),
    disclosurePercentage: z.number().min(0).max(100),
    comparablePostingCount: z.number().int().nonnegative(),
    excluded: z.strictObject({
      missingBounds: z.number().int().nonnegative(),
      predicted: z.number().int().nonnegative(),
      unknownPrediction: z.number().int().nonnegative(),
      invalidBounds: z.number().int().nonnegative(),
      unknownContext: z.number().int().nonnegative(),
    }),
    groups: z.array(salaryGroupSchema),
  }),
});

export type MarketStatistics = z.infer<typeof marketStatisticsSchema>;
