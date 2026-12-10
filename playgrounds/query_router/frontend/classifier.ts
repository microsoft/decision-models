import { z } from "zod";
import { fieldsFromQuestions, specQuestions, systemOneSpecSchema, type SpecFieldInput } from "@/lib/system-one-spec";

export const requirementLabels = [
  "editFileInPlace",
  "verifyAndFix",
  "extendedExecution",
  "recurringOrTriggered",
  "exhaustiveSweep",
  "multiDeliverable",
  "signedInBrowser",
  "authorSkill",
  "none",
] as const;

export const breadthLabels = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"] as const;
export const reasoningAgents = ["sol", "terra", "luna"] as const;
export type RequirementLabel = typeof requirementLabels[number];
export type ReasoningAgent = typeof reasoningAgents[number];
export type Provider = "pi" | "jev";

export const defaultQueries = [
  "Update the attached launch plan with the new dates and return the revised file.",
  "Build a sales dashboard, verify every chart renders correctly, and fix any broken formulas.",
  "Every Monday morning, summarize new customer escalations from email and Teams.",
  "Read every document in the project folder and extract all unresolved commitments.",
  "Create a launch brief and a separate executive presentation using only the facts below.",
  "Sign in to our travel portal and book the least expensive refundable flight.",
  "Create and package a reusable skill that reviews pull requests for accessibility issues.",
  "Translate this paragraph into French: Our next release focuses on reliability.",
  "Search my calendar and files for the attendees, agenda, pre-reads, and prior action items.",
  "Across the last four meeting transcripts, what risks kept recurring and what is unresolved?",
];

export const choiceQuestionSchema = z.object({
  type: z.literal("choice"),
  instructions: z.string().min(20).max(8000),
  criteria: z.record(z.string(), z.string()),
}).strict();

export const promptSetSchema = z.object({
  requirement: choiceQuestionSchema.refine(
    value => sameKeys(value.criteria, requirementLabels),
    "Requirement labels must match the supported label set.",
  ),
  breadth: choiceQuestionSchema.refine(
    value => sameKeys(value.criteria, breadthLabels),
    "Breadth labels must contain 0 through 10.",
  ),
}).strict();

export type PromptSet = z.infer<typeof promptSetSchema>;

export function classifierSpecFields(prompts: PromptSet) {
  return fieldsFromQuestions(prompts);
}

export function classifierSpecPrompts(fields: SpecFieldInput[]): PromptSet {
  return promptSetSchema.parse(specQuestions(fields));
}

export function validateClassifierSpec(fields: SpecFieldInput[]): string | null {
  const parsed = systemOneSpecSchema.safeParse(fields);
  if (!parsed.success) return parsed.error.issues[0].message;
  const prompts = promptSetSchema.safeParse(specQuestions(parsed.data));
  return prompts.success ? null : prompts.error.issues[0].message;
}

export const targetSchema = z.object({
  index: z.number().int().nonnegative(),
  requirement: z.enum(requirementLabels),
  breadth: z.number().int().min(0).max(10),
});
export type Target = z.infer<typeof targetSchema>;

export const resultSchema = z.object({
  index: z.number().int().nonnegative(),
  requirement: z.object({
    label: z.enum(requirementLabels),
    confidence: z.number().min(0).max(1),
    probabilities: z.record(z.string(), z.number()),
  }),
  breadth: z.object({
    label: z.enum(breadthLabels),
    confidence: z.number().min(0).max(1),
    probabilities: z.record(z.string(), z.number()),
  }),
});
export type Classification = z.infer<typeof resultSchema>;

export type AlignmentScore = {
  requirement: number;
  breadth: number;
  total: number;
};

export function alignmentScore(results: Classification[], targets: Target[]): AlignmentScore {
  const byIndex = new Map(results.map(result => [result.index, result]));
  let requirement = 0;
  let breadth = 0;
  for (const target of targets) {
    const result = byIndex.get(target.index);
    const requirementMatch = result?.requirement.label === target.requirement;
    const breadthMatch = Number(result?.breadth.label) === target.breadth;
    requirement += Number(requirementMatch);
    breadth += Number(breadthMatch);
  }
  const total = targets.length;
  return {
    requirement: total ? requirement / total : 0,
    breadth: total ? breadth / total : 0,
    total,
  };
}

export function meetsLabelAlignment(score: AlignmentScore, threshold: number) {
  return score.requirement >= threshold && score.breadth >= threshold;
}

export function improvesLabelAlignment(candidate: AlignmentScore, best: AlignmentScore) {
  return candidate.requirement >= best.requirement
    && candidate.breadth >= best.breadth
    && (candidate.requirement > best.requirement || candidate.breadth > best.breadth);
}

export function averageQueryLatency(totalElapsedMs: number, queryCount: number) {
  if (!Number.isFinite(totalElapsedMs) || totalElapsedMs < 0 || queryCount < 1) {
    return null;
  }
  return totalElapsedMs / queryCount;
}

function sameKeys(record: Record<string, string>, expected: readonly string[]) {
  const keys = Object.keys(record);
  return keys.length === expected.length && expected.every(key => keys.includes(key));
}
