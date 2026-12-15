import { describe, expect, it } from "vitest";
import {
  changeSpecType, fieldsFromQuestions, sameSpec, specQuestions,
  systemOneQuestionsSchema, systemOneSpecSchema, type SpecFieldInput,
} from "./system-one-spec";

const choice: SpecFieldInput = {
  id: "quality", instructions: "Judge visible quality.",
  options: [{ label: "clear", description: "Clear." }, { label: "crowded", description: "Crowded." }],
};

describe("System One spec", () => {
  it("round trips native Box questions without manufacturing criteria", () => {
    const box = changeSpecType(choice, "box");
    const questions = specQuestions([box]);
    expect(questions).toEqual({ quality: { type: "box", instructions: choice.instructions } });
    expect(box.options).toEqual([]);
    expect(fieldsFromQuestions(questions)).toEqual([box]);
    expect(systemOneQuestionsSchema.safeParse({
      quality: { ...questions.quality, criteria: {} },
    }).success).toBe(false);
    expect(systemOneSpecSchema.safeParse([{ ...box, options: choice.options }]).success).toBe(false);
    expect(systemOneSpecSchema.safeParse([changeSpecType(box, "choice")]).success).toBe(true);
    expect(systemOneSpecSchema.safeParse([changeSpecType(box, "score")]).success).toBe(true);
    expect(systemOneSpecSchema.safeParse([{ ...choice, options: [] }]).success).toBe(false);
  });

  it("exports exact API-native shapes for all three primitives and round trips IDs", () => {
    const fields = [
      choice,
      { ...changeSpecType(choice, "noul"), id: "collision" },
      { ...changeSpecType(choice, "score"), id: "legibility" },
    ];
    const questions = specQuestions(fields);
    expect(questions.quality).toEqual({
      type: "choice", instructions: choice.instructions, criteria: { clear: "Clear.", crowded: "Crowded." },
    });
    expect(questions.collision).toMatchObject({ type: "noul", criteria: { true: expect.any(String), false: expect.any(String) } });
    expect(questions.legibility).toEqual({ type: "score", instructions: choice.instructions, criteria: ["Clear.", "Crowded."] });
    expect(sameSpec(fieldsFromQuestions(questions), fields)).toBe(true);
    expect(fieldsFromQuestions(questions).every(field => !("name" in field))).toBe(true);
    expect(systemOneSpecSchema.safeParse([{ ...choice, name: "Unsupported display name" }]).success).toBe(false);
  });

  it("normalizes Noul key order and rejects invalid IDs, duplicates, and unordered Score levels", () => {
    const questions = systemOneQuestionsSchema.parse({
      condition: { type: "noul", instructions: "Is it visible?", criteria: { false: "Absent.", true: "Present." } },
    });
    expect(specQuestions(fieldsFromQuestions(questions))).toEqual(questions);
    expect(systemOneSpecSchema.safeParse([choice, choice]).success).toBe(false);
    expect(systemOneSpecSchema.safeParse([{ ...choice, id: "constructor" }]).success).toBe(false);
    expect(systemOneSpecSchema.safeParse([{ ...choice, type: "score" }]).success).toBe(false);
    expect(systemOneQuestionsSchema.safeParse({ x: { type: "score", instructions: "Degree?", criteria: ["Only one."] } }).success).toBe(false);
  });
});
