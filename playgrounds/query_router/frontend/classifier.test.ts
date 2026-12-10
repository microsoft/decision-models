import { describe, expect, it } from "vitest";
import {
  alignmentScore,
  averageQueryLatency,
  classifierSpecFields,
  classifierSpecPrompts,
  improvesLabelAlignment,
  meetsLabelAlignment,
  promptSetSchema,
  requirementLabels,
  validateClassifierSpec,
} from "./classifier";

describe("query classifier contracts", () => {
  it("round trips API labels and long classifier instructions through the shared spec", () => {
    const prompts = promptSetSchema.parse({
      requirement: { type: "choice", instructions: "A".repeat(8000), criteria: Object.fromEntries(requirementLabels.map(label => [label, label])) },
      breadth: { type: "choice", instructions: "Classify this evidence breadth carefully.", criteria: Object.fromEntries(Array.from({ length: 11 }, (_, index) => [String(index), String(index)])) },
    });
    const fields = classifierSpecFields(prompts);
    expect(validateClassifierSpec(fields)).toBeNull();
    expect(classifierSpecPrompts(fields)).toEqual(prompts);
    expect(fields[0].id).toBe("requirement");
    expect(fields[0]).not.toHaveProperty("name");
    expect(validateClassifierSpec(fields.slice(1))).not.toBeNull();
  });

  it("scores requirement and breadth agreement independently", () => {
    const score = alignmentScore([
      {
        index: 0,
        requirement: { label: "none", confidence: 1, probabilities: { none: 1 } },
        breadth: { label: "1", confidence: 1, probabilities: { "1": 1 } },
      },
      {
        index: 1,
        requirement: { label: "multiDeliverable", confidence: 1, probabilities: { multiDeliverable: 1 } },
        breadth: { label: "0", confidence: 1, probabilities: { "0": 1 } },
      },
    ], [
      { index: 0, requirement: "none", breadth: 0 },
      { index: 1, requirement: "multiDeliverable", breadth: 0 },
    ]);
    expect(score).toEqual({ requirement: 1, breadth: 0.5, total: 2 });
    expect(meetsLabelAlignment(score, 0.9)).toBe(false);
  });

  it("only accepts prompt candidates that improve a label without regressing the other", () => {
    const best = { requirement: 0.8, breadth: 0.7, total: 10 };
    expect(improvesLabelAlignment(
      { requirement: 0.9, breadth: 0.7, total: 10 },
      best,
    )).toBe(true);
    expect(improvesLabelAlignment(
      { requirement: 0.9, breadth: 0.6, total: 10 },
      best,
    )).toBe(false);
    expect(meetsLabelAlignment(
      { requirement: 0.9, breadth: 0.9, total: 10 },
      0.9,
    )).toBe(true);
  });

  it("requires complete fixed option sets for learned prompts", () => {
    const requirement = Object.fromEntries(requirementLabels.map(label => [label, label]));
    const breadth = Object.fromEntries(Array.from({ length: 11 }, (_, value) => [String(value), String(value)]));
    expect(promptSetSchema.safeParse({
      requirement: { type: "choice", instructions: "Classify this requirement carefully.", criteria: requirement },
      breadth: { type: "choice", instructions: "Classify this evidence breadth carefully.", criteria: breadth },
    }).success).toBe(true);
    delete requirement.none;
    expect(promptSetSchema.safeParse({
      requirement: { type: "choice", instructions: "Classify this requirement carefully.", criteria: requirement },
      breadth: { type: "choice", instructions: "Classify this evidence breadth carefully.", criteria: breadth },
    }).success).toBe(false);
  });

  it("calculates observed average latency per query", () => {
    expect(averageQueryLatency(1200, 10)).toBe(120);
    expect(averageQueryLatency(1200, 0)).toBeNull();
    expect(averageQueryLatency(-1, 10)).toBeNull();
  });
});
