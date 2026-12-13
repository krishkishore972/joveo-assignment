import { z } from "zod";
import { adzunaSearchInputSchema } from "../jobs/adzuna-schemas.js";
import { salaryPeriodSchema } from "../jobs/posting-schema.js";
import { marketStatisticsSchema } from "./market-schemas.js";
import { hiringRequestSchema } from "./schemas.js";
import { skillFrequencySchema } from "./skill-schemas.js";

export const confidenceSchema = z.enum(["High", "Medium", "Low"]);

// Evidence-count ceilings, not statistical confidence intervals or market coverage.
export function confidenceForCount(
  count: number,
): z.infer<typeof confidenceSchema> {
  return count >= 50 ? "High" : count >= 10 ? "Medium" : "Low";
}

const salaryBandSchema = z.strictObject({
  currency: z.string().regex(/^[A-Z]{3}$/),
  period: salaryPeriodSchema,
  min: z.number().positive(),
  max: z.number().positive(),
  postingCount: z.number().int().positive(),
  postingIds: z.array(z.string().min(1)).min(1),
});

const sourceUrlSchema = z.url().refine((value) => {
  const url = new URL(value);
  return (
    ["http:", "https:"].includes(url.protocol) && !url.username && !url.password
  );
}, "Source URLs must be public HTTP(S) URLs without embedded credentials");

export const marketBriefSchema = z
  .strictObject({
    scope: z.strictObject({
      role: z.string().trim().min(1).max(120),
      location: z.string().trim().min(1).max(160),
      country: adzunaSearchInputSchema.shape.country,
    }),
    summary: z.array(z.string().trim().min(1).max(600)).min(2).max(3),
    statistics: marketStatisticsSchema,
    skills: z.array(skillFrequencySchema),
    insights: z
      .array(
        z.strictObject({
          dimension: z.enum(["demand", "compensation", "skills"]),
          finding: z.string().trim().min(1).max(600),
          confidence: confidenceSchema,
          postingCount: z.number().int().nonnegative(),
          postingIds: z.array(z.string().min(1)),
        }),
      )
      .min(3)
      .max(6),
    recommendations: z.strictObject({
      suggestedTitle: z.string().trim().min(1).max(120),
      salaryBand: salaryBandSchema.nullable(),
      topSkills: z.array(z.string().min(1).max(80)).max(5),
    }),
    hiringOutlook: z.strictObject({
      label: z.enum(["Favourable", "Competitive", "Hard to fill"]),
      reason: z
        .string()
        .trim()
        .min(1)
        .max(300)
        .regex(/^[^\r\n]+$/),
    }),
    runNotes: z.strictObject({
      request: hiringRequestSchema,
      clarificationHistory: z.array(
        z.strictObject({
          questions: z.array(z.string().min(1)).min(1).max(3),
          answer: z.string().min(1),
        }),
      ),
      postingsRetrieved: z.number().int().nonnegative(),
      postingsAnalysed: z.number().int().nonnegative(),
      postingsExcluded: z.number().int().nonnegative(),
      targetPostings: z.number().int().positive(),
      targetMet: z.boolean(),
      searchAttempts: z.number().int().min(1).max(4),
      broadeningAttempts: z.number().int().min(0).max(2),
      maxSearchCalls: z.number().int().min(1).max(4),
      stopReason: z.enum([
        "target_reached",
        "call_budget_reached",
        "searches_exhausted",
      ]),
      assumptions: z.array(z.string().min(1).max(600)),
      limitations: z.array(z.string().min(1).max(600)),
      attribution: z.literal("The Adzuna API"),
    }),
    sources: z.array(
      z.strictObject({
        id: z.string().min(1),
        title: z.string().min(1),
        url: sourceUrlSchema.nullable(),
      }),
    ),
  })
  .superRefine((brief, ctx) => {
    const issue = (message: string, path: (string | number)[]) =>
      ctx.addIssue({ code: "custom", message, path });
    const ids = new Set(brief.sources.map((source) => source.id));
    const count = brief.runNotes.postingsAnalysed;
    if (
      ids.size !== brief.sources.length ||
      ids.size !== count ||
      brief.statistics.sampleSize !== count
    ) {
      issue(
        "Analysed count, unique sources, and statistics sample must agree",
        ["sources"],
      );
    }
    const notes = brief.runNotes;
    if (notes.postingsRetrieved !== count + notes.postingsExcluded) {
      issue("Retrieved count must equal analysed plus excluded", ["runNotes"]);
    }
    if (
      notes.targetMet !== count >= notes.targetPostings ||
      (notes.stopReason === "target_reached") !== notes.targetMet
    ) {
      issue("Target outcome contradicts the analysed count or stop reason", [
        "runNotes",
      ]);
    }
    if (
      notes.searchAttempts > notes.maxSearchCalls ||
      notes.broadeningAttempts >= notes.searchAttempts ||
      (notes.stopReason === "call_budget_reached" &&
        notes.searchAttempts !== notes.maxSearchCalls)
    ) {
      issue("Search progress contradicts its budget or stop reason", [
        "runNotes",
      ]);
    }

    const references = (
      postingIds: string[],
      postingCount: number,
      path: (string | number)[],
    ) => {
      if (
        new Set(postingIds).size !== postingIds.length ||
        postingCount !== postingIds.length ||
        postingIds.some((id) => !ids.has(id))
      ) {
        issue("Posting counts must match unique, known evidence IDs", path);
      }
    };
    const rank = { Low: 0, Medium: 1, High: 2 };
    const dimensions = new Set(
      brief.insights.map((insight) => insight.dimension),
    );
    for (const dimension of ["demand", "compensation", "skills"] as const) {
      if (!dimensions.has(dimension)) {
        issue("Insights must cover demand, compensation, and skills", [
          "insights",
        ]);
      }
    }
    brief.insights.forEach((insight, index) => {
      references(insight.postingIds, insight.postingCount, ["insights", index]);
      if (
        rank[insight.confidence] >
        rank[confidenceForCount(insight.postingCount)]
      ) {
        issue("Confidence exceeds its supporting sample-size ceiling", [
          "insights",
          index,
          "confidence",
        ]);
      }
    });
    brief.skills.forEach((skill, index) => {
      references(skill.postingIds, skill.postingCount, ["skills", index]);
      const percentage = count
        ? Math.round((skill.postingCount / count) * 10_000) / 100
        : 0;
      if (skill.postingPercentage !== percentage) {
        issue("Skill percentage must use all analysed postings", [
          "skills",
          index,
        ]);
      }
    });
    const skillNames = new Set(brief.skills.map((skill) => skill.name));
    if (
      skillNames.size !== brief.skills.length ||
      new Set(brief.recommendations.topSkills).size !==
        brief.recommendations.topSkills.length ||
      brief.recommendations.topSkills.some((name) => !skillNames.has(name))
    ) {
      issue("Recommended skills must be distinct names from the evidence", [
        "recommendations",
        "topSkills",
      ]);
    }
    brief.statistics.employers.top.forEach((employer, index) =>
      references(employer.postingIds, employer.postingCount, [
        "statistics",
        "employers",
        "top",
        index,
      ]),
    );
    brief.statistics.salaries.groups.forEach((group, index) => {
      references(group.postingIds, group.postingCount, [
        "statistics",
        "salaries",
        "groups",
        index,
      ]);
      if (group.q1 > group.median || group.median > group.q3) {
        issue("Salary quartiles must be ordered", [
          "statistics",
          "salaries",
          "groups",
          index,
        ]);
      }
    });
    const band = brief.recommendations.salaryBand;
    if (band) {
      references(band.postingIds, band.postingCount, [
        "recommendations",
        "salaryBand",
      ]);
      const bandIds = new Set(band.postingIds);
      const supported = brief.statistics.salaries.groups.some(
        (group) =>
          group.currency === band.currency &&
          group.period === band.period &&
          group.postingCount >= 5 &&
          group.postingCount === band.postingCount &&
          group.postingIds.every((id) => bandIds.has(id)) &&
          band.min === group.q1 &&
          band.max === group.q3,
      );
      if (!supported) {
        issue(
          "Salary band requires the middle 50% of at least five comparable postings",
          ["recommendations", "salaryBand"],
        );
      }
    }
  });

export type MarketBrief = z.infer<typeof marketBriefSchema>;
