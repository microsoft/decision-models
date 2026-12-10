import { z } from "zod";
import {
  fieldsFromQuestions,
  specQuestions,
  systemOneSpecSchema,
  type SpecFieldInput,
} from "./system-one-spec";

const choiceQuestionSchema = z.object({
  type: z.literal("choice"),
  instructions: z.string(),
  criteria: z.record(z.string(), z.string()),
});
const noulQuestionSchema = z.object({
  type: z.literal("noul"),
  instructions: z.string(),
  criteria: z.object({ true: z.string(), false: z.string() }),
});
const scoreQuestionSchema = z.object({
  type: z.literal("score"),
  instructions: z.string(),
  criteria: z.array(z.string()),
});

export const decisionLabQuestionsSchema = z.record(
  z.string(),
  z.discriminatedUnion("type", [choiceQuestionSchema, noulQuestionSchema, scoreQuestionSchema]),
);

export const decisionLabProfileSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  corpus_title: z.string(),
  source_url: z.string().url(),
  questions: decisionLabQuestionsSchema,
  examples: z.array(z.object({
    name: z.string(),
    state: z.record(z.string(), z.unknown()),
  })),
});

const answerSchema = z.object({
  type: z.enum(["choice", "noul", "score"]),
  value: z.union([z.string(), z.number()]),
  confidence: z.number().nullish(),
  max: z.number().optional(),
  probabilities: z.record(z.string(), z.number()).optional(),
});

export const decisionLabResultSchema = z.object({
  provider: z.literal("pi"),
  answers: z.record(z.string(), answerSchema),
  decision: z.object({ action: z.string(), basis: z.string() }),
  usage: z.record(z.string(), z.unknown()),
  pi_elapsed_ms: z.number().nonnegative().optional(),
});

export type DecisionLabProfile = z.infer<typeof decisionLabProfileSchema>;
export type DecisionLabResult = z.infer<typeof decisionLabResultSchema>;
export const decisionBatchEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("result"), id: z.string().uuid(),
    result: decisionLabResultSchema.optional(), error: z.string().optional(),
  }).refine(event => Boolean(event.result) !== Boolean(event.error),
    "A batch result must contain either a result or an error."),
  z.object({ type: z.literal("done") }),
  z.object({ type: z.literal("error"), detail: z.string() }),
]);
export type DecisionLabId =
  | "ticket-router"
  | "firewall"
  | "code-reviewer"
  | "product-onboarding";

export function decisionLabSpecFields(profile: DecisionLabProfile) {
  return fieldsFromQuestions(profile.questions);
}

export function decisionLabSpecQuestions(fields: SpecFieldInput[]) {
  return decisionLabProfileSchema.shape.questions.parse(specQuestions(fields));
}

export function validateDecisionLabSpec(
  fields: SpecFieldInput[],
  defaults: SpecFieldInput[],
): string | null {
  const parsed = systemOneSpecSchema.safeParse(fields);
  if (!parsed.success) return parsed.error.issues[0].message;
  if (fields.length !== defaults.length) return "Question IDs are bound by this demo.";
  for (const defaultField of defaults) {
    const field = fields.find(candidate => candidate.id === defaultField.id);
    if (!field) return `Question ${defaultField.id} is required.`;
    if ((field.type ?? "choice") !== (defaultField.type ?? "choice")) {
      return `${defaultField.id} must remain a ${defaultField.type ?? "choice"} question.`;
    }
    if (
      field.options.length !== defaultField.options.length
      || field.options.some((option, index) => option.label !== defaultField.options[index].label)
    ) {
      return `${defaultField.id} option labels are bound by the application.`;
    }
  }
  return null;
}
