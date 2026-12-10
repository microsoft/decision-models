import { z } from "zod";

export const extractionTypes = ["text", "number", "duration", "date", "time", "datetime", "list"] as const;
export const durationUnits = ["seconds", "minutes", "hours", "days", "weeks", "months", "years"] as const;
const common = {
  instructions: z.string().max(8000).optional(),
  null_threshold: z.number().min(0).max(1).optional(),
};
const decimals = z.number().int().min(0).max(6).optional();
const numeric = { decimals, integer: z.boolean().optional() };
export const extractionFieldSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("text"), ...common }).strict(),
  z.object({ type: z.literal("number"), ...common, ...numeric, unit: z.string().min(1).max(80).optional() }).strict(),
  z.object({ type: z.literal("duration"), ...common, ...numeric, unit: z.enum(durationUnits).optional() }).strict(),
  z.object({ type: z.literal("date"), ...common }).strict(),
  z.object({ type: z.literal("time"), ...common }).strict(),
  z.object({ type: z.literal("datetime"), ...common }).strict(),
  z.object({ type: z.literal("list"), ...common, items: z.enum(["text", "number", "date"]), decimals }).strict(),
]).superRefine((field, ctx) => {
  if (field.type === "list" && field.decimals !== undefined && field.items !== "number") {
    ctx.addIssue({ code: "custom", message: "Decimals apply only to number lists.", path: ["decimals"] });
  }
});
const fieldName = z.string().regex(/^[A-Za-z_][A-Za-z0-9_.-]{0,63}$/)
  .refine(name => !["constructor", "prototype", "__proto__"].includes(name), "Reserved field name.");
export const extractionFieldsSchema = z.record(fieldName, extractionFieldSchema)
  .refine(fields => Object.keys(fields).length >= 1 && Object.keys(fields).length <= 64, "Provide 1–64 fields.");
export type ExtractionFields = z.infer<typeof extractionFieldsSchema>;

const editorFieldSchema = z.object({
  name: fieldName, type: z.enum(extractionTypes), ...common,
  ...numeric, unit: z.string().optional(), items: z.enum(["text", "number", "date"]).optional(),
}).strict();
export type ExtractionEditorField = z.infer<typeof editorFieldSchema>;

export function fieldsToEditor(fields: ExtractionFields): ExtractionEditorField[] {
  return Object.entries(fields).map(([name, field]) => ({ name, ...field }));
}

export function editorToFields(fields: ExtractionEditorField[]): ExtractionFields {
  z.array(editorFieldSchema).min(1).max(64).parse(fields);
  if (new Set(fields.map(field => field.name)).size !== fields.length) {
    throw new Error("Field names must be unique.");
  }
  return extractionFieldsSchema.parse(Object.fromEntries(fields.map(({ name, ...field }) => [
    name, Object.fromEntries(Object.entries(field).filter(([, value]) => value !== undefined)),
  ])));
}

export function validateExtractionEditor(fields: ExtractionEditorField[]) {
  try {
    editorToFields(fields);
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : "Invalid extraction fields.";
  }
}

export function changeExtractionType(field: ExtractionEditorField, type: ExtractionEditorField["type"]): ExtractionEditorField {
  return {
    name: field.name, type,
    ...(field.instructions !== undefined ? { instructions: field.instructions } : {}),
    ...(field.null_threshold !== undefined ? { null_threshold: field.null_threshold } : {}),
    ...(type === "list" ? { items: "text" as const } : {}),
    ...(type === "duration" ? { unit: "seconds" } : {}),
  };
}

export const MAX_EXTRACTION_IMAGE_BYTES = 8 * 1024 * 1024;
const dataUrl = z.string().max(11_185_000).regex(/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/)
  .refine(value => {
    const encoded = value.slice(value.indexOf(",") + 1);
    return encoded.length % 4 === 0 && encoded.length * 3 / 4 - (encoded.match(/=+$/)?.[0].length ?? 0) <= MAX_EXTRACTION_IMAGE_BYTES;
  }, "Images must be valid base64 and no larger than 8 MiB.");
export const extractionRequestSchema = z.object({
  state: z.string().max(100_000), images: z.array(dataUrl).max(4),
  reference_date: z.iso.date(), fields: extractionFieldsSchema,
}).strict().refine(value => value.state.trim().length > 0 || value.images.length > 0, "Provide text or at least one image.");

const span = z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative()]);
const scalar = z.union([z.string(), z.number(), z.null()]);
export const extractionResponseSchema = z.object({
  model: z.string().min(1),
  answers: z.record(z.string(), z.object({
    type: z.enum(extractionTypes),
    value: z.union([scalar, z.array(z.union([z.string(), z.number()]))]),
    guess: z.union([scalar, z.array(z.union([z.string(), z.number()]))]).optional(),
    p_null: z.number().min(0).max(1), confidence: z.number().min(0).max(1),
    source: z.string().optional(), span: span.optional(), spans: z.array(span).optional(),
    confidences: z.array(z.number().min(0).max(1)).optional(), unit: z.string().optional(),
  })),
  truncated: z.boolean(), usage: z.record(z.string(), z.unknown()),
  latency_ms: z.number().nonnegative(), round_trip_ms: z.number().nonnegative(),
  pi_elapsed_ms: z.number().nonnegative().optional(),
});
export type ExtractionResponse = z.infer<typeof extractionResponseSchema>;
export type ExtractionAnswer = ExtractionResponse["answers"][string];

export function parseExtractionResponse(raw: unknown, fields: ExtractionFields): ExtractionResponse {
  const response = extractionResponseSchema.parse(raw);
  const names = Object.keys(fields);
  if (Object.keys(response.answers).length !== names.length ||
    names.some(name => response.answers[name]?.type !== fields[name].type)) {
    throw new Error("Extraction returned missing, unexpected, or mismatched fields.");
  }
  for (const name of names) {
    const field = fields[name];
    const value = response.answers[name].value;
    if (field.type === "list") {
      if (!Array.isArray(value) || value.some(item => typeof item !== (field.items === "number" ? "number" : "string"))) {
        throw new Error("Extraction returned an invalid list.");
      }
    } else if (value !== null && typeof value !== (field.type === "number" || field.type === "duration" ? "number" : "string")) {
      throw new Error("Extraction returned an invalid typed value.");
    }
  }
  return response;
}

export function sourceExcerpt(state: string, span: [number, number]) {
  return Array.from(state).slice(span[0], span[1]).join("");
}
