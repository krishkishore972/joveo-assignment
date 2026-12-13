import { confidenceForCount, marketBriefSchema, type MarketBrief } from "./brief-schema.js";
import type { MarketStatistics } from "./market-schemas.js";
import type { ScoutStateData } from "./state.js";

export type BriefInput = Pick<ScoutStateData,
  "request" | "clarificationHistory" | "searchPlan" | "postings" | "relevantPostings" |
  "excludedPostings" | "skillFrequencies" | "skillInputTruncatedIds" | "marketStats" |
  "searchProgress" | "searchDecision" | "maxSearchCalls" | "searchError"
>;
type SalaryGroup = MarketStatistics["salaries"]["groups"][number];

export function selectSalaryGroup(
  groups: readonly SalaryGroup[],
  currency?: string,
): SalaryGroup | null {
  return groups.filter(group => !currency || group.currency === currency)
    .sort((a, b) => b.postingCount - a.postingCount ||
      a.currency.localeCompare(b.currency, "en") || a.period.localeCompare(b.period, "en"))[0] ?? null;
}

function outlook(stats: MarketStatistics): MarketBrief["hiringOutlook"] {
  if (stats.sampleSize < 20) return {
    label: "Competitive",
    reason: "Insufficient evidence to assess hiring difficulty; Competitive is a conservative default, not an observed market result.",
  };
  if (stats.sampleSize >= 100 && stats.employers.distinctEmployerCount >= 20 &&
      stats.recency.last7Days / stats.sampleSize >= 0.5) return {
    label: "Hard to fill",
    reason: "High recent advertising across many employers suggests competition; this demand proxy does not measure candidate supply.",
  };
  if (stats.employers.distinctEmployerCount > 0 && stats.employers.distinctEmployerCount <= 3) return {
    label: "Favourable",
    reason: "Few distinct employers appear in this sample, suggesting limited observed ad competition; candidate supply is not measured.",
  };
  return {
    label: "Competitive",
    reason: "Multiple employers advertise this profile; this is a job-ad competition proxy, not a measurement of candidate supply.",
  };
}

function safeSourceUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password
      ? url.href : null;
  } catch { return null; }
}

export function buildBrief(state: BriefInput): MarketBrief {
  const { marketStats: stats, searchPlan: plan, searchDecision: decision } = state;
  if (!stats || !plan || decision?.action !== "analyse" || state.searchError) {
    throw new Error("Completed market analysis is required before writing a brief");
  }
  const ids = state.relevantPostings.map(posting => posting.id);
  const group = selectSalaryGroup(stats.salaries.groups, state.request.currency);
  const topSkill = state.skillFrequencies[0];
  const sources = state.relevantPostings.map(posting => ({
    id: posting.id, title: posting.title, url: safeSourceUrl(posting.sourceUrl),
  }));
  const limitations = [
    "Retrieved adverts are a sample, not the total number of open jobs or a measure of candidate supply.",
    "Adzuna descriptions are snippets; skills are explicit mentions, capped at eight per posting, not exhaustive requirements.",
  ];
  if (!decision.targetMet) limitations.push(
    `The target of ${plan.targetPostings} relevant postings was not reached; collection stopped because ${decision.reason}.`,
  );
  if (stats.sampleSize < 20) limitations.push("Sparse evidence: interpretations are directional only.");
  if (state.skillInputTruncatedIds.length) limitations.push(
    `Skill input was additionally limited to the first 1000 characters for ${state.skillInputTruncatedIds.length} postings.`,
  );
  if (stats.salaries.excluded.unknownContext) limitations.push(
    `${stats.salaries.excluded.unknownContext} non-predicted salary records lack verified currency or period and were not compared.`,
  );
  if (!group) limitations.push("No comparable salary group matches the available evidence and requested currency; no pay band is recommended.");
  else if (group.postingCount < 5 || group.singleBoundCount) limitations.push(
    "No salary band is recommended without at least five comparable, fully bounded pay observations.",
  );
  if (sources.some(source => source.url === null)) limitations.push(
    "Some source URLs are unavailable or unsafe; posting IDs are retained for audit.",
  );
  if (stats.recency.invalidDateCount || stats.recency.futureDateCount) limitations.push(
    "Invalid and future dates are excluded from recency windows and reported separately.",
  );

  const salaryBand = group && group.postingCount >= 5 && group.singleBoundCount === 0 ? {
    currency: group.currency, period: group.period, min: group.q1, max: group.q3,
    postingCount: group.postingCount, postingIds: group.postingIds,
  } : null;
  const skillConfidence = topSkill ? confidenceForCount(topSkill.postingCount) : "Low";
  const salaryConfidence = group ? confidenceForCount(group.postingCount) : "Low";
  const demandConfidence = confidenceForCount(stats.sampleSize);
  return marketBriefSchema.parse({
    scope: { role: plan.titleVariants[0], location: plan.location, country: plan.country },
    summary: stats.sampleSize === 0 ? [
      "No relevant job postings were found for the agreed role and location.",
      "The available evidence is insufficient to estimate pay or hiring difficulty.",
    ] : [
      "The retrieved adverts provide a sample of hiring activity for the agreed role and location.",
      "Pay and skill findings should be interpreted within the evidence and collection limits below.",
    ],
    statistics: stats,
    skills: state.skillFrequencies,
    insights: [
      {
        dimension: "demand",
        finding: stats.sampleSize
          ? `The relevant sample contains ${stats.sampleSize} adverts across ${stats.employers.distinctEmployerCount} named employers.`
          : "No relevant adverts were analysed; no demand conclusion is supported.",
        confidence: (stats.recency.invalidDateCount || stats.recency.futureDateCount) && demandConfidence === "High"
          ? "Medium" : demandConfidence,
        postingCount: ids.length, postingIds: ids,
      },
      {
        dimension: "compensation",
        finding: group
          ? `${group.currency}/${group.period}: median ${group.median}; middle 50% ${group.q1}–${group.q3}.`
          : "No verified comparable salary sample is available; a salary estimate cannot be supported.",
        confidence: group?.singleBoundCount && salaryConfidence === "High" ? "Medium" : salaryConfidence,
        postingCount: group?.postingCount ?? 0, postingIds: group?.postingIds ?? [],
      },
      {
        dimension: "skills",
        finding: topSkill
          ? `${topSkill.name} is explicitly mentioned in ${topSkill.postingCount} of ${stats.sampleSize} relevant snippets (${topSkill.postingPercentage}%).`
          : "No explicit skills were extracted from the supplied description snippets.",
        confidence: skillConfidence === "High" ? "Medium" : skillConfidence,
        postingCount: topSkill?.postingCount ?? 0, postingIds: topSkill?.postingIds ?? [],
      },
    ],
    recommendations: {
      suggestedTitle: plan.titleVariants[0],
      salaryBand,
      topSkills: state.skillFrequencies.slice(0, 5).map(skill => skill.name),
    },
    hiringOutlook: outlook(stats),
    runNotes: {
      request: state.request,
      clarificationHistory: state.clarificationHistory,
      postingsRetrieved: state.postings.length,
      postingsAnalysed: ids.length,
      postingsExcluded: state.excludedPostings.length,
      targetPostings: plan.targetPostings,
      targetMet: decision.targetMet,
      searchAttempts: state.searchProgress.searchAttempts,
      broadeningAttempts: state.searchProgress.broadeningAttempts,
      maxSearchCalls: state.maxSearchCalls,
      stopReason: decision.reason,
      assumptions: [
        "Confidence ceilings: High requires at least fifty supporting postings; Medium at least ten; otherwise Low. These are evidence heuristics, not statistical intervals.",
        "Skill confidence is capped at Medium because snippets and extraction caps can omit requirements.",
        "Salary statistics use range midpoints or the available single bound, linear-interpolation quartiles, and separate currency/period groups without conversion.",
        "Salary recommendations use q1–q3 only for at least five comparable observations with both bounds present.",
        "The suggested title is the agreed plan's primary title, not an inferred market preference.",
        "Outlook is a demand proxy: below twenty postings defaults to Competitive; at least one hundred postings, twenty employers and half recent implies Hard to fill; otherwise up to three known employers implies Favourable; remaining cases are Competitive. Candidate supply is unmeasured.",
      ],
      limitations,
      attribution: "The Adzuna API",
    },
    sources,
  });
}
