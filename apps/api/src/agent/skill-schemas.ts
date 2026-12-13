import { z } from "zod";

export const skillBatchSize = 5;

export const skillEvidenceSchema = z.strictObject({
  name: z.string().trim().min(1).max(80),
  evidence: z.string().trim().min(1).max(160),
});

export const postingSkillsSchema = z.strictObject({
  id: z.string().min(1),
  skills: z.array(skillEvidenceSchema).max(8),
});

export const skillExtractionResponseSchema = z.strictObject({
  postings: z.array(z.strictObject({
    id: postingSkillsSchema.shape.id,
    skills: z.array(z.strictObject({
      name: skillEvidenceSchema.shape.name,
      evidenceId: z.string().min(1),
    })).max(8),
  })).max(skillBatchSize),
});

export type PostingSkills = z.infer<typeof postingSkillsSchema>;

export const skillFrequencySchema = z.strictObject({
  name: z.string().min(1).max(80),
  postingCount: z.number().int().positive(),
  postingPercentage: z.number().min(0).max(100),
  postingIds: z.array(z.string().min(1)).min(1),
});

export type SkillFrequency = z.infer<typeof skillFrequencySchema>;
