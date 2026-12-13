import type { AdzunaJob, AdzunaSearchInput } from "./adzuna-schemas.js";
import { jobPostingSchema, type JobPosting } from "./posting-schema.js";

/**
 * Adzuna returns redirect URLs carrying the account's application ID in
 * `utm_source`. Published briefs expose these URLs, so drop that parameter.
 */
function publicSourceUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    url.searchParams.delete("utm_source");
    return url.toString();
  } catch {
    return value;
  }
}

export function normalizePostings(
  jobs: readonly AdzunaJob[],
  country: AdzunaSearchInput["country"],
): JobPosting[] {
  const seen = new Set<string>();
  const postings: JobPosting[] = [];

  for (const job of jobs) {
    if (seen.has(job.id)) continue;
    seen.add(job.id);
    postings.push(
      jobPostingSchema.parse({
        source: "adzuna",
        id: job.id,
        country,
        title: job.title.trim(),
        description: job.description.trim(),
        postedAt: job.created,
        sourceUrl: publicSourceUrl(job.redirect_url ?? null),
        employer: job.company?.display_name?.trim() || null,
        location: job.location?.display_name?.trim() || null,
        // Preserve provider bounds; currency and pay period are not normalized here.
        salaryMin: job.salary_min ?? null,
        salaryMax: job.salary_max ?? null,
        salaryCurrency: null,
        salaryPeriod: null,
        salaryIsPredicted:
          job.salary_is_predicted == null
            ? null
            : String(job.salary_is_predicted) === "1",
      }),
    );
  }
  return postings;
}
