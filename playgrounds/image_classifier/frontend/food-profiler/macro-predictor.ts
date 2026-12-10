import { z } from "zod";

const nonnegative = z.number().finite().nonnegative();
const probability = z.number().finite().min(0).max(1);
export const macroPolicySchema = z.object({
  classification_threshold: z.number().min(0.5).max(0.95),
});
const sourceSchema = z.object({
  name: z.string(), url: z.string().url(), license: z.string(), license_url: z.string().url(),
  attribution: z.string(), description: z.string(), metadata_sha256: z.record(z.string(), z.string()),
});
export const mealKeys = [
  "content", "portion", "protein", "carbs", "fat", "vegetarian", "vegan", "keto_style",
] as const;
const dimensionSchema = z.object({
  id: z.enum(mealKeys), title: z.string(), type: z.literal("choice"),
  instructions: z.string(), criteria: z.record(z.string(), z.string()),
});
export const macroProfileSchema = z.object({
  version: z.string(), benchmark_version: z.string(), model: z.string(), configured: z.boolean(),
  source: sourceSchema, policy: macroPolicySchema,
  dimensions: z.array(dimensionSchema).length(8),
  samples: z.array(z.object({
    id: z.string(), name: z.string(), dish_id: z.string(),
    split: z.enum(["development", "holdout"]), image_url: z.string().url(),
    image_sha256: z.string(),
    thumbnail: z.string().startsWith("data:image/jpeg;base64,"),
  })).min(1),
});
export const macroSampleSchema = z.object({
  id: z.string(), image: z.string().startsWith("data:image/png;base64,"),
});
const nutrientsSchema = z.object({
  calories: nonnegative, protein_g: nonnegative, carbs_g: nonnegative, fat_g: nonnegative,
});
export const macroReferenceResponseSchema = z.object({
  id: z.string(),
  reference: z.object({
    grams: nonnegative, nutrients: nutrientsSchema,
    ingredients: z.array(z.object({
      id: z.string(), name: z.string(), grams: nonnegative, nutrients: nutrientsSchema,
    })),
  }),
});
const classificationSchema = z.object({
  label: z.string(), selected_label: z.string(), selected_probability: probability,
  probabilities: z.record(z.string(), probability),
  reason: z.enum([
    "low_probability", "model_unclear", "content_unclear", "not_food", "conflicting_judgments",
  ]).nullable(),
});
export const macroPredictionSchema = z.object({
  version: z.string(), model: z.string(), endpoint_host: z.string().nullable(),
  image_sha256: z.string(), policy: macroPolicySchema,
  status: z.enum(["profiled", "partial", "abstained", "not_food"]),
  assessments: z.object({
    content: classificationSchema, portion: classificationSchema,
    protein: classificationSchema, carbs: classificationSchema, fat: classificationSchema,
    vegetarian: classificationSchema, vegan: classificationSchema, keto_style: classificationSchema,
  }),
  warnings: z.array(z.string()),
  calls: z.array(z.object({
    phase: z.literal("profile"), state: z.record(z.string(), z.unknown()),
    questions: z.record(z.string(), z.unknown()), answers: z.record(z.string(), z.unknown()),
    usage: z.record(z.string(), z.unknown()), elapsed_ms: nonnegative,
  })).length(1),
  input_tokens: z.number().int().nonnegative().nullable(),
  output_tokens: z.number().int().nonnegative().nullable(), elapsed_ms: nonnegative,
  pi_elapsed_ms: nonnegative.optional(),
});
export type MacroProfile = z.infer<typeof macroProfileSchema>;
export type MacroPrediction = z.infer<typeof macroPredictionSchema>;
export type MacroPolicy = z.infer<typeof macroPolicySchema>;

export function mealLabel(label: string) {
  const labels: Record<string, string> = {
    food: "Food", drink: "Drink", both: "Food and drink", neither: "Neither",
    small: "Small", medium: "Medium", large: "Large", low: "Low", high: "High",
    compatible: "Appears compatible", contradiction: "Visible contradiction",
    unknown: "Unclear", not_applicable: "Not applicable",
  };
  return labels[label] ?? label;
}
