import { z } from "zod";
import { type SpecFieldInput } from "@/lib/system-one-spec";

export function boxFields(targets: string[]): SpecFieldInput[] {
  return targets.map(target => ({
    id: target.toLowerCase().replace(/^(?:the|an?)\s+/, "").replace(/[^a-z0-9]+/g, "-"),
    type: "box", instructions: `Find ${target} in \`photo\`.`, options: [],
  }));
}

export function validateBoxSpec(fields: SpecFieldInput[]) {
  if (fields.length < 1 || fields.length > 4) return "Provide one to four box questions.";
  if (fields.some(field => field.type !== "box")) return "This endpoint supports only Box questions.";
  if (fields.some(field => {
    const references = field.instructions.match(/`[^`]*`/g) ?? [];
    return references.length < 1 || references.length > 4 ||
      references.some(reference => reference !== "`photo`") ||
      field.instructions.replaceAll("`photo`", "").includes("`");
  })) return "Name the image as `photo` in every question (at most four references per question).";
  return null;
}

export const boxSchema = z.object({
  top: z.number().min(0).max(1),
  bottom: z.number().min(0).max(1),
  left: z.number().min(0).max(1),
  right: z.number().min(0).max(1),
}).refine(box => box.top < box.bottom && box.left < box.right, "Invalid box edges");

export const boxResponseSchema = z.object({
  model: z.string().min(1),
  results: z.array(z.object({
    id: z.string().min(1),
    target: z.string().min(1),
    type: z.literal("box"),
    box: boxSchema,
    confidence: z.number().min(0).max(1),
  })).min(1).max(4),
  usage: z.record(z.string(), z.unknown()),
  latency_ms: z.number().nonnegative(),
  pi_elapsed_ms: z.number().nonnegative().optional(),
});

export type BoxResponse = z.infer<typeof boxResponseSchema>;
export type BoxEdges = z.infer<typeof boxSchema>;

export function boxStyle(box: BoxEdges) {
  return {
    top: `${box.top * 100}%`,
    left: `${box.left * 100}%`,
    width: `${(box.right - box.left) * 100}%`,
    height: `${(box.bottom - box.top) * 100}%`,
  };
}

export const boxSamples = [
  { id: "desk", name: "Desk essentials", width: 1000, height: 700,
    caption: "Objects and spatial language",
    targets: ["the open notebook", "the coffee cup", "the phone"] },
  { id: "parcel", name: "Delivery parcel", width: 1000, height: 700,
    caption: "Labels within a larger object",
    targets: ["the white shipping label", "the barcode", "the fragile sticker"] },
  { id: "invoice", name: "Invoice", width: 760, height: 1000,
    caption: "Document regions and handwriting",
    targets: ["the handwritten signature", "the total due amount", "the invoice number"] },
  { id: "dashboard", name: "Analytics screen", width: 1100, height: 720,
    caption: "Interface elements and charts",
    targets: ["the Export CSV button", "the weekly orders chart", "the Revenue card"] },
].map(sample => ({ ...sample, src: `/datasets/bounding-boxes/${sample.id}.png` }));
