import { z } from "zod";

export const adzunaSearchInputSchema = z.strictObject({
  country: z.enum([
    "gb",
    "us",
    "at",
    "au",
    "be",
    "br",
    "ca",
    "ch",
    "de",
    "es",
    "fr",
    "in",
    "it",
    "mx",
    "nl",
    "nz",
    "pl",
    "sg",
    "za",
  ]),
  query: z.string().trim().min(1).max(200),
  location: z.string().trim().min(1).max(160),
  page: z.number().int().min(1).default(1),
  // Our conservative page-size limit, not a documented Adzuna maximum.
  resultsPerPage: z.number().int().min(1).max(50).default(50),
  maxDaysOld: z.number().int().min(1).max(90).default(30),
});

export const adzunaJobSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string(),
  created: z.string().min(1),
  redirect_url: z.url().nullish(),
  company: z.object({ display_name: z.string().nullish() }).nullish(),
  location: z
    .object({
      display_name: z.string().nullish(),
      area: z.array(z.string()).nullish(),
    })
    .nullish(),
  salary_min: z.number().nullish(),
  salary_max: z.number().nullish(),
  salary_is_predicted: z
    .union([z.literal(0), z.literal(1), z.literal("0"), z.literal("1")])
    .nullish(),
});

export const adzunaSearchResponseSchema = z.object({
  count: z.number().int().nonnegative().optional(),
  results: z.array(adzunaJobSchema),
});

export type AdzunaSearchInput = z.infer<typeof adzunaSearchInputSchema>;
export type AdzunaJob = z.infer<typeof adzunaJobSchema>;
export type AdzunaSearchResponse = z.infer<typeof adzunaSearchResponseSchema>;
