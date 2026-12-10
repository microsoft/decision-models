import { z } from "zod";
import { specFieldSchema, type SpecFieldInput } from "@/lib/system-one-spec";

export const fashionLabels = [
  "t-shirt-top",
  "trouser",
  "pullover",
  "dress",
  "coat",
  "sandal",
  "shirt",
  "sneaker",
  "bag",
  "ankle-boot",
] as const;

export type FashionLabel = typeof fashionLabels[number];
export const slideQualityLabels = ["great", "okay", "bad"] as const;
export const imageLabels = [...fashionLabels, ...slideQualityLabels] as const;

export type SlideQualityLabel = typeof slideQualityLabels[number];
export type ImageLabel = typeof imageLabels[number];
export type ImageTask = "fashion" | "slide-quality";
export type ImageModel = "pi" | "luna" | "sol";
export type ClassificationOption = { label: string; description: string };
export type ClassificationCriterion = SpecFieldInput & { name?: string };

export const defaultCriteria: Record<ImageTask, ClassificationCriterion[]> = {
  fashion: [{
    id: "garment-type",
    instructions: "Which Fashion-MNIST category best matches the single visible garment?",
    options: [
      { label: "t-shirt-top", description: "A T-shirt, tank top, or other short-sleeved top." },
      { label: "trouser", description: "A pair of trousers or pants." },
      { label: "pullover", description: "A pullover, sweater, or long-sleeved knit top." },
      { label: "dress", description: "A dress." },
      { label: "coat", description: "A coat or jacket." },
      { label: "sandal", description: "An open sandal." },
      { label: "shirt", description: "A collared or button-front shirt." },
      { label: "sneaker", description: "A sneaker or athletic shoe." },
      { label: "bag", description: "A handbag, shoulder bag, or similar bag." },
      { label: "ankle-boot", description: "An ankle boot." },
    ],
  }],
  "slide-quality": [
    {
      id: "spatial-integrity",
      instructions: "Do any separate slide elements visibly collide or get clipped? Inspect every character, text line, value, chart, shape, container, and slide edge.",
      options: [
        { label: "clear", description: "Every character and element is visibly separate. No characters from different text blocks touch, cross, interleave, or occupy the same space; nothing is covered or cut off." },
        { label: "crowded", description: "Gaps are uncomfortably small or boundaries touch, but every glyph and data mark remains separate and fully visible. If separate text strings interleave or cross, choose overlapping-or-cropped instead." },
        { label: "overlapping-or-cropped", description: "Any characters from separate text strings visibly touch, cross, or interleave; a title and subtitle occupy the same space; a value intrudes into another label or cell; content crosses a plot or shape; or content is cut off." },
      ],
    },
    {
      id: "text-legibility",
      instructions: "How legible is the essential text at normal slide-viewing size? Consider font size, foreground/background contrast, busy backgrounds, and chart labels.",
      options: [
        { label: "readable", description: "Every essential text string is comfortably legible and visually separate, with sufficient size and contrast. No other text is printed through it." },
        { label: "strained", description: "Essential text is still decipherable but requires effort because characters from separate strings collide or overprint, or because text is small, faint, tightly spaced, or on a distracting background." },
        { label: "unreadable", description: "An essential title, statement, or data label cannot be reliably read or reconstructed because collision, size, contrast, background, or rendering obscures it." },
      ],
    },
    {
      id: "content-density",
      instructions: "How visually focused or busy is the slide? Judge both total information and local concentration: inspect whether separate text blocks or objects pile into the same region, even when the slide contains few words.",
      options: [
        { label: "focused", description: "Information is manageable and visually separated. Distinct text blocks and objects occupy their own regions with open space; no local pileup competes with the main message." },
        { label: "busy", description: "The main message remains identifiable, but separate text blocks or objects are visibly piled into the same local region, including a title printed through its subtitle, or many elements compete for attention." },
        { label: "overloaded", description: "Severe visual pileup or too many words, bullets, data points, or objects prevents a viewer from finding the main message quickly." },
      ],
    },
    {
      id: "visual-hierarchy",
      instructions: "Are the title, subtitle, and body visually separated into an unambiguous reading order? Inspect the title area character by character for text intersections, not only whether the intended order can be guessed.",
      options: [
        { label: "clear", description: "Title, subtitle, and body occupy distinct non-overlapping regions; their size and placement make primary and secondary roles immediate." },
        { label: "weak", description: "Title, subtitle, and body remain physically separate and the intended order can be inferred, but competing emphasis, imbalance, or loose grouping makes it less immediate." },
        { label: "broken", description: "Choose this if any title characters touch, cross, or interleave with subtitle characters, even when both can be guessed. Also choose it when the title is below body content or grouping otherwise destroys the reading order." },
      ],
    },
    {
      id: "style-consistency",
      instructions: "How cohesive is the slide's visible design system? Compare fonts, colors, backgrounds, icons, shapes, and repeated component treatments.",
      options: [
        { label: "cohesive", description: "Fonts, colors, backgrounds, spacing, alignment, and repeated components form one coherent system. Title and subtitle treatments occupy intentional, separate positions." },
        { label: "mixed", description: "Most styling is related, but one or more visible treatments break the system, including inconsistent spacing or alignment that makes title and subtitle collide, or noticeably different fonts, colors, icons, or components." },
        { label: "inconsistent", description: "Multiple incompatible fonts, colors, backgrounds, spacing rules, alignments, icons, or component styles make the slide look assembled from unrelated systems." },
      ],
    },
  ],
};

export const fashionSamples: Array<{
  label: FashionLabel;
  name: string;
  src: string;
}> = [
  { label: "t-shirt-top", name: "T-shirt / top", src: "/datasets/fashion-mnist/0-t-shirt-top.png" },
  { label: "trouser", name: "Trouser", src: "/datasets/fashion-mnist/1-trouser.png" },
  { label: "pullover", name: "Pullover", src: "/datasets/fashion-mnist/2-pullover.png" },
  { label: "dress", name: "Dress", src: "/datasets/fashion-mnist/3-dress.png" },
  { label: "coat", name: "Coat", src: "/datasets/fashion-mnist/4-coat.png" },
  { label: "sandal", name: "Sandal", src: "/datasets/fashion-mnist/5-sandal.png" },
  { label: "shirt", name: "Shirt", src: "/datasets/fashion-mnist/6-shirt.png" },
  { label: "sneaker", name: "Sneaker", src: "/datasets/fashion-mnist/7-sneaker.png" },
  { label: "bag", name: "Bag", src: "/datasets/fashion-mnist/8-bag.png" },
  { label: "ankle-boot", name: "Ankle boot", src: "/datasets/fashion-mnist/9-ankle-boot.png" },
];

export const slideDecks = [{
  id: "q3-board-review",
  name: "Q3 board review",
  sourceName: "Synthetic Q3 board review (original public fixture)",
  slides: Array.from({ length: 6 }, (_, index) => {
    const number = index + 1;
    const directory = `slide-${String(number).padStart(2, "0")}`;
    return {
      number,
      name: `Slide ${number}`,
      variants: slideQualityLabels.map((label, variantIndex) => ({
        label,
        name: `Variant ${variantIndex + 1}`,
        src: `/datasets/powerpoint-slides/q3-board-review/${directory}/${label}.png`,
      })),
    };
  }),
}];

const imageResultBase = {
  id: z.string().min(1),
  name: z.string().min(1),
  confidence: z.number().min(0).max(1).optional(),
  probabilities: z.record(z.string(), z.number()).optional(),
};
export const imageResultSchema = z.union([
  z.object({ ...imageResultBase, type: z.literal("choice").optional(), label: z.string().min(1) }),
  z.object({ ...imageResultBase, type: z.literal("noul"), value: z.number().min(0).max(1) }),
  z.object({ ...imageResultBase, type: z.literal("score"), value: z.number().min(0).max(9), max: z.number().int().min(1).max(9) })
    .refine(answer => answer.value <= answer.max, "Score exceeds the final ordered level."),
]);

export type ImageResult = z.infer<typeof imageResultSchema>;
export const imageCallResponseSchema = z.object({
  results: z.array(imageResultSchema).min(1),
  usage: z.record(z.string(), z.unknown()),
});
export type ImageCallResponse = z.infer<typeof imageCallResponseSchema>;
export const classificationOptionSchema = z.object({
  label: z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/),
  description: z.string().trim().min(1).max(300),
});
export const classificationCriterionSchema = specFieldSchema.safeExtend({
  name: z.string().trim().min(1).max(60).optional(),
}).refine(field => field.type !== "box", "Box questions are not supported by this playground.");
export const classificationCriteriaSchema = z.array(classificationCriterionSchema).min(1).max(8).refine(
  fields => new Set(fields.map(field => field.id)).size === fields.length,
  "Question IDs must be unique.",
);

export function imageUsageTokens(usage: Record<string, unknown>) {
  return {
    input: tokenCount(usage, "inputTokens", "input_tokens"),
    output: tokenCount(usage, "outputTokens", "output_tokens"),
  };
}

export function imageModelName(model: ImageModel) {
  if (model === "pi") return "Multimodal Pi";
  return model === "luna" ? "GPT-5.6 Luna" : "GPT-5.6 Sol";
}

function tokenCount(usage: Record<string, unknown>, camel: string, snake: string) {
  const value = usage[camel] ?? usage[snake];
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : null;
}
