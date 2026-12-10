import { describe, expect, it } from "vitest";
import {
  changeExtractionType, editorToFields, extractionFieldsSchema, extractionRequestSchema,
  fieldsToEditor, parseExtractionResponse, sourceExcerpt, validateExtractionEditor,
} from "./extraction";
import { extractionSamples } from "./extraction-corpus";

describe("typed extraction contract", () => {
  it("keeps every corpus field in its native shape and covers every type and evidence mode", () => {
    const types = new Set<string>();
    for (const sample of extractionSamples) {
      expect(extractionFieldsSchema.parse(sample.fields)).toEqual(sample.fields);
      expect(editorToFields(fieldsToEditor(sample.fields))).toEqual(sample.fields);
      Object.values(sample.fields).forEach(field => types.add(field.type));
    }
    expect([...types].sort()).toEqual(["date", "datetime", "duration", "list", "number", "text", "time"]);
    expect(extractionSamples.some(sample => sample.images.length === 4 && sample.state)).toBe(true);
    expect(extractionSamples.some(sample => !sample.images.length && sample.state)).toBe(true);
    expect(extractionSamples.some(sample => sample.images.length && !sample.state)).toBe(true);
  });
  it.each([
    { type: "box" }, { type: "estimate" }, { type: "forecast" },
    { type: "text", unit: "g" }, { type: "number", decimals: 7 },
    { type: "duration", unit: "fortnights" }, { type: "list" },
    { type: "list", items: "text", decimals: 2 }, { type: "number", integer: "true" },
  ])("rejects unsupported or type-inappropriate options: %j", field => {
    expect(extractionFieldsSchema.safeParse({ field }).success).toBe(false);
  });
  it("rejects duplicate, reserved, malformed and excessive field names", () => {
    const row = { name: "field", type: "text" as const };
    expect(validateExtractionEditor([row, row])).toMatch(/unique/);
    for (const name of ["1field", "field name", "constructor", "prototype", "__proto__", "x".repeat(65)]) {
      expect(validateExtractionEditor([{ ...row, name }])).not.toBeNull();
    }
    expect(validateExtractionEditor(Array.from({ length: 65 }, (_, i) => ({ ...row, name: `field_${i}` })))).not.toBeNull();
  });
  it("clears incompatible options on type changes and ignores removed optional properties", () => {
    const initial = { name: "field", type: "number" as const, decimals: 2, integer: true, unit: "USD" };
    expect(changeExtractionType(initial, "text")).toEqual({ name: "field", type: "text" });
    expect(editorToFields([{ ...changeExtractionType(initial, "list"), unit: undefined, integer: undefined }]))
      .toEqual({ field: { type: "list", items: "text" } });
  });
  it("validates empty evidence, four-image limits, ISO dates and exact image byte boundaries", () => {
    const image = "data:image/png;base64,eA==";
    const payload = { state: "", images: [image], reference_date: "2026-10-31", fields: { text: { type: "text" } } };
    expect(extractionRequestSchema.safeParse(payload).success).toBe(true);
    expect(extractionRequestSchema.safeParse({ ...payload, images: [] }).success).toBe(false);
    expect(extractionRequestSchema.safeParse({ ...payload, images: Array(4).fill(image) }).success).toBe(true);
    expect(extractionRequestSchema.safeParse({ ...payload, images: Array(5).fill(image) }).success).toBe(false);
    expect(extractionRequestSchema.safeParse({ ...payload, reference_date: "2026-02-30" }).success).toBe(false);
    const encoded = Buffer.alloc(8 * 1024 * 1024).toString("base64");
    expect(extractionRequestSchema.safeParse({ ...payload, images: [`data:image/png;base64,${encoded}`] }).success).toBe(true);
    const over = Buffer.alloc(8 * 1024 * 1024 + 1).toString("base64");
    expect(extractionRequestSchema.safeParse({ ...payload, images: [`data:image/png;base64,${over}`] }).success).toBe(false);
  });
  it("uses Unicode codepoint offsets, not UTF-16 positions", () => {
    expect(sourceExcerpt("😀 Invoice DEMO-42", [10, 17])).toBe("DEMO-42");
  });
  it("preserves null image text, guesses, lists and truncation without rewriting answers", () => {
    const fields = { merchant: { type: "text" as const }, totals: { type: "list" as const, items: "number" as const } };
    const response = {
      model: "pi-typed-t2-preview", latency_ms: 430, round_trip_ms: 850, truncated: true, usage: { passes: 2 },
      answers: {
        merchant: { type: "text", value: null, guess: "HARBOR CAFE", source: "image:1", p_null: .01, confidence: .98 },
        totals: { type: "list", value: [7.5, 14.5], p_null: .01, confidence: .98, confidences: [.9, .8] },
      },
    };
    expect(parseExtractionResponse(response, fields)).toEqual(response);
    expect(() => parseExtractionResponse({ ...response, answers: {} }, fields)).toThrow(/missing/);
    expect(() => parseExtractionResponse({ ...response, answers: {
      ...response.answers, totals: { ...response.answers.totals, value: null },
    } }, fields)).toThrow(/list/);
  });
});
