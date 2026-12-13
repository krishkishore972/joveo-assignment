import { z } from "zod";
import { salaryPeriodSchema, type JobPosting } from "../jobs/posting-schema.js";
import {
  marketStatisticsSchema,
  type MarketStatistics,
} from "./market-schemas.js";

const postingDateSchema = z.union([
  z.iso.datetime({ offset: true }),
  z.iso.date(),
]);
const day = 24 * 60 * 60 * 1000;

function percentile(sorted: number[], proportion: number): number {
  const rank = (sorted.length - 1) * proportion;
  const lower = Math.floor(rank);
  return (
    sorted[lower]! +
    (sorted[Math.ceil(rank)]! - sorted[lower]!) * (rank - lower)
  );
}

export function summarizeMarket(
  postings: readonly JobPosting[],
  asOf: Date = new Date(),
): MarketStatistics {
  const now = asOf.getTime();
  if (!Number.isFinite(now))
    throw new Error("Invalid statistics observation time");
  if (new Set(postings.map((posting) => posting.id)).size !== postings.length) {
    throw new Error("Market statistics require unique posting IDs");
  }
  const employers = new Map<string, { name: string; postingIds: string[] }>();
  let unknownPostingCount = 0;
  const recency = {
    last7Days: 0,
    last30Days: 0,
    olderThan30Days: 0,
    invalidDateCount: 0,
    futureDateCount: 0,
  };
  const excluded = {
    missingBounds: 0,
    predicted: 0,
    unknownPrediction: 0,
    invalidBounds: 0,
    unknownContext: 0,
  };
  let disclosedPostingCount = 0;
  const groups = new Map<
    string,
    {
      currency: string;
      period: z.infer<typeof salaryPeriodSchema>;
      observations: Array<{ id: string; value: number; singleBound: boolean }>;
    }
  >();

  for (const posting of postings) {
    const employer = posting.employer?.trim().replace(/\s+/g, " ");
    if (!employer) unknownPostingCount += 1;
    else {
      const key = employer.toLowerCase();
      let group = employers.get(key);
      if (!group) {
        group = { name: employer, postingIds: [] };
        employers.set(key, group);
      }
      group.postingIds.push(posting.id);
    }

    if (!postingDateSchema.safeParse(posting.postedAt).success) {
      recency.invalidDateCount += 1;
    } else {
      // ISO date-only strings represent midnight UTC; windows are rolling durations.
      const postedAt = Date.parse(posting.postedAt);
      if (postedAt > now) recency.futureDateCount += 1;
      else {
        if (postedAt >= now - 7 * day) recency.last7Days += 1;
        if (postedAt >= now - 30 * day) recency.last30Days += 1;
        else recency.olderThan30Days += 1;
      }
    }

    const min = posting.salaryMin ?? null;
    const max = posting.salaryMax ?? null;
    if (min === null && max === null) {
      excluded.missingBounds += 1;
      continue;
    }
    if (posting.salaryIsPredicted === true) {
      excluded.predicted += 1;
      continue;
    }
    if (posting.salaryIsPredicted !== false) {
      excluded.unknownPrediction += 1;
      continue;
    }
    if (
      [min, max].some(
        (value) => value !== null && (!Number.isFinite(value) || value <= 0),
      ) ||
      (min !== null && max !== null && min > max)
    ) {
      excluded.invalidBounds += 1;
      continue;
    }
    disclosedPostingCount += 1;
    const currency = posting.salaryCurrency?.trim().toUpperCase();
    const period = salaryPeriodSchema.safeParse(posting.salaryPeriod);
    if (!currency || !/^[A-Z]{3}$/.test(currency) || !period.success) {
      excluded.unknownContext += 1;
      continue;
    }
    const key = `${currency}:${period.data}`;
    let group = groups.get(key);
    if (!group) {
      group = { currency, period: period.data, observations: [] };
      groups.set(key, group);
    }
    group.observations.push({
      id: posting.id,
      value: min === null ? max! : max === null ? min : min + (max - min) / 2,
      singleBound: min === null || max === null,
    });
  }

  const salaryGroups = [...groups.values()]
    .map((group) => {
      const sorted = group.observations
        .map((item) => item.value)
        .sort((a, b) => a - b);
      return {
        currency: group.currency,
        period: group.period,
        postingCount: sorted.length,
        singleBoundCount: group.observations.filter((item) => item.singleBound)
          .length,
        median: percentile(sorted, 0.5),
        q1: percentile(sorted, 0.25),
        q3: percentile(sorted, 0.75),
        postingIds: group.observations.map((item) => item.id).sort(),
      };
    })
    .sort(
      (a, b) =>
        a.currency.localeCompare(b.currency, "en") ||
        a.period.localeCompare(b.period, "en"),
    );

  return marketStatisticsSchema.parse({
    asOf: asOf.toISOString(),
    sampleSize: postings.length,
    employers: {
      knownPostingCount: postings.length - unknownPostingCount,
      unknownPostingCount,
      distinctEmployerCount: employers.size,
      top: [...employers.values()]
        .map((group) => ({
          name: group.name,
          postingCount: group.postingIds.length,
          postingIds: [...group.postingIds].sort(),
        }))
        .sort(
          (a, b) =>
            b.postingCount - a.postingCount ||
            a.name.localeCompare(b.name, "en"),
        )
        .slice(0, 10),
    },
    recency,
    salaries: {
      disclosedPostingCount,
      disclosurePercentage: postings.length
        ? Math.round((disclosedPostingCount / postings.length) * 10_000) / 100
        : 0,
      comparablePostingCount: salaryGroups.reduce(
        (count, group) => count + group.postingCount,
        0,
      ),
      excluded,
      groups: salaryGroups,
    },
  });
}
