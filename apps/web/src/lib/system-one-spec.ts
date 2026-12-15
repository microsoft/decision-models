import { z } from "zod";

const identifier = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,39}$/)
  .refine(value => !["constructor", "prototype", "__proto__"].includes(value), "Reserved identifier.");
const optionIdentifier = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/)
  .refine(value => !["constructor", "prototype", "__proto__"].includes(value), "Reserved identifier.");
const description = z.string().trim().min(1).max(8000);
const optionSchema = z.object({ label: optionIdentifier, description }).strict();

export const specFieldSchema = z.object({
  id: identifier,
  type: z.enum(["noul", "choice", "score", "box"]).default("choice"),
  instructions: description,
  options: z.array(optionSchema).max(12),
}).strict().superRefine((field, context) => {
  if (field.type === "box" ? field.options.length !== 0 : field.options.length < 2) {
    context.addIssue({ code: "custom", message: field.type === "box"
      ? "Box questions do not have criteria." : "Provide at least two options.", path: ["options"] });
  }
  if (new Set(field.options.map(option => option.label)).size !== field.options.length) {
    context.addIssue({ code: "custom", message: "Option labels must be unique.", path: ["options"] });
  }
  if (field.type === "noul" && (
    field.options.length !== 2 || field.options[0].label !== "true" || field.options[1].label !== "false"
  )) {
    context.addIssue({ code: "custom", message: "Noul requires true and false criteria.", path: ["options"] });
  }
  if (field.type === "score" && (
    field.options.length > 10 || field.options.some((option, index) => option.label !== String(index))
  )) {
    context.addIssue({ code: "custom", message: "Score requires 2–10 ordered levels numbered from 0.", path: ["options"] });
  }
});
export type SpecField = z.infer<typeof specFieldSchema>;
export type SpecFieldInput = z.input<typeof specFieldSchema>;
export type SpecType = SpecField["type"];

export function sameSpec(left: SpecFieldInput[], right: SpecFieldInput[]) {
  const normalize = (fields: SpecFieldInput[]) => fields.map(field => ({
    id: field.id, type: field.type ?? "choice", instructions: field.instructions,
    options: field.options.map(option => ({ label: option.label, description: option.description })),
  }));
  return JSON.stringify(normalize(left)) === JSON.stringify(normalize(right));
}

export const systemOneSpecSchema = z.array(specFieldSchema).min(1).max(8).refine(
  fields => new Set(fields.map(field => field.id)).size === fields.length,
  "Question IDs must be unique.",
);

export const scalarQuestionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("choice"), instructions: description, criteria: z.record(optionIdentifier, description)
    .refine(criteria => Object.keys(criteria).length >= 2 && Object.keys(criteria).length <= 12, "Choice requires 2–12 options.") }).strict(),
  z.object({ type: z.literal("noul"), instructions: description, criteria: z.object({ true: description, false: description }).strict() }).strict(),
  z.object({ type: z.literal("score"), instructions: description, criteria: z.array(description).min(2).max(10) }).strict(),
]);
export const boxQuestionSchema = z.object({ type: z.literal("box"), instructions: description }).strict();
export const systemOneQuestionSchema = z.union([scalarQuestionSchema, boxQuestionSchema]);
export const scalarQuestionsSchema = z.record(identifier, scalarQuestionSchema)
  .refine(questions => Object.keys(questions).length >= 1 && Object.keys(questions).length <= 8, "Provide 1–8 questions.");
export const systemOneQuestionsSchema = z.record(identifier, systemOneQuestionSchema)
  .refine(questions => Object.keys(questions).length >= 1 && Object.keys(questions).length <= 8, "Provide 1–8 questions.");
export type SystemOneQuestions = z.infer<typeof systemOneQuestionsSchema>;

export function specQuestions(fields: SpecFieldInput[]): SystemOneQuestions {
  return Object.fromEntries(systemOneSpecSchema.parse(fields).map(field => {
    if (field.type === "box") return [field.id, {
      type: field.type, instructions: field.instructions,
    }];
    if (field.type === "score") return [field.id, {
      type: field.type, instructions: field.instructions, criteria: field.options.map(option => option.description),
    }];
    if (field.type === "noul") return [field.id, {
      type: field.type, instructions: field.instructions,
      criteria: { true: field.options[0].description, false: field.options[1].description },
    }];
    return [field.id, {
      type: field.type, instructions: field.instructions,
      criteria: Object.fromEntries(field.options.map(option => [option.label, option.description])),
    }];
  }));
}

export function fieldsFromQuestions(questions: SystemOneQuestions): SpecField[] {
  return Object.entries(questions).map(([id, question]) => ({
    id,
    type: question.type,
    instructions: question.instructions,
    options: question.type === "box" ? [] : question.type === "noul"
      ? [{ label: "true", description: question.criteria.true }, { label: "false", description: question.criteria.false }]
      : question.type === "score"
      ? question.criteria.map((description, index) => ({ label: String(index), description }))
      : Object.entries(question.criteria).map(([label, description]) => ({ label, description })),
  }));
}

export function changeSpecType(field: SpecFieldInput, type: SpecType): SpecField {
  const previousOptions = field.options.length >= 2 ? field.options : [
    { label: "meets-criterion", description: "Describe visible evidence for this option." },
    { label: "needs-attention", description: "Describe visible evidence for this option." },
  ];
  const options = type === "box" ? [] : type === "noul"
    ? [
        { label: "true", description: "The visible evidence supports this condition." },
        { label: "false", description: "The condition is absent or not supported by visible evidence." },
      ]
    : type === "score"
      ? previousOptions.slice(0, 10).map((option, index) => ({ ...option, label: String(index) }))
      : previousOptions.map(option => ({ ...option }));
  return { ...field, type, options };
}
