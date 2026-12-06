import { z } from "zod";

export const RequirementCategorySchema = z.enum([
  "deliverable", "feature", "constraint", "deadline", "responsibility", "content", "acceptance_criteria", "other"
]);
export const RequirementStatusSchema = z.enum(["confirmed", "unclear", "missing"]);
export const PrioritySchema = z.enum(["high", "medium", "low"]);

export const ExtractionSchema = z.object({
  requirements: z.array(z.object({
    item: z.string().min(2).max(80).refine((value) => value.trim().split(/\\s+/).length <= 8, "Requirement labels must be 8 words or fewer."),
    category: RequirementCategorySchema,
    status: RequirementStatusSchema,
    evidenceQuote: z.string().max(500),
    reason: z.string().max(280)
  }).strict()).max(35),
  vagueTerms: z.array(z.object({
    term: z.string().min(1).max(100),
    evidenceQuote: z.string().min(1).max(180),
    whyItNeedsClarification: z.string().min(2).max(240)
  }).strict()).max(15),
  questions: z.array(z.object({
    question: z.string().min(8).max(280),
    priority: PrioritySchema,
    topic: z.string().min(1).max(100)
  }).strict()).max(12)
}).strict();

export type Extraction = z.infer<typeof ExtractionSchema>;
export type AnalysisResult = Extraction & { evidence: { verified: number; downgraded: number } };

export const SaveBriefSchema = z.object({
  sourceRequest: z.string().trim().min(1).max(8000),
  analysis: ExtractionSchema.extend({
    evidence: z.object({ verified: z.number().int().nonnegative(), downgraded: z.number().int().nonnegative() }).strict()
  }),
  content: z.string().min(1).max(30000)
}).strict();
