import { describe, expect, it } from "vitest";
import { calibrationView, formatDuration } from "./data";

describe("calibrationView", () => {
  it("shows a check's fixtures with their thresholds", () => {
    const view = calibrationView({
      id: "hud-legible", version: 2, requirements: ["hud"], calibrated: true,
      fixtures: [{ name: "clear", expect: "pass", why: "big HUD", value: 0.9, margin: 0.2, correct: true }],
    });
    expect(view.subtitle).toBe("v2 · hud");
    expect(view.rows).toEqual([{ name: "clear", expect: "pass", value: 0.9, threshold: 0.7, correct: true, why: "big HUD" }]);
  });

  it("shows a quiz's accuracy against its minimum, whether reported as fixtures or cases", () => {
    const view = calibrationView({ id: "quiz-hud", minAccuracy: 1, calibrated: true, cases: [{ name: "blank", expect: "fail", accuracy: 0.33, correct: true }] });
    expect(view.subtitle).toBe("quiz · min accuracy 1");
    expect(view.rows).toEqual([{ name: "blank", expect: "fail", value: 0.33, threshold: 1, correct: true, why: undefined }]);
  });

  it("shows pairwise matchups: the strong reference must win and others must not", () => {
    const view = calibrationView({
      id: "look-compare", calibrated: true,
      strongVsGeneric: { candidate: 0.99, consistent: true, wins: true },
      genericVsPlain: { candidate: 0.49, consistent: false, wins: false },
    });
    expect(view.rows.map((r) => [r.name, r.expect, r.correct])).toEqual([["strongVsGeneric", "pass", true], ["genericVsPlain", "fail", true]]);
  });

  it("reads older layouts: matchups keyed by name with an expect map, and shouldWin rows", () => {
    const keyed = calibrationView({
      id: "look-compare", calibrated: true, expect: { richBeatsGeneric: "win", plainBeatsGeneric: "no win" },
      rows: { richBeatsGeneric: { candidate: 0.99, wins: true }, plainBeatsGeneric: { candidate: 0.7, wins: true } },
    });
    expect(keyed.rows.map((r) => [r.name, r.expect, r.correct])).toEqual([["richBeatsGeneric", "pass", true], ["plainBeatsGeneric", "fail", false]]);
    const listed = calibrationView({ id: "compare-play", floorMin: 0.7, rows: [{ name: "generic", shouldWin: false, candidate: 0.2, wins: false }] });
    expect(listed.rows[0]).toMatchObject({ expect: "fail", correct: true, threshold: 0.5 });
  });

  it("falls back to the report's note when it has no per-fixture values", () => {
    const view = calibrationView({ id: "journeys", note: "Run against a reference build.", rows: [{ id: "start" }] });
    expect(view).toMatchObject({ calibrated: false, rows: [], note: "Run against a reference build.", subtitle: "" });
  });
});

describe("formatDuration", () => {
  it("carries rounded seconds into the minute instead of showing 60s", () => {
    expect(formatDuration(71 * 60_000 + 59_600)).toBe("72m 00s");
    expect(formatDuration(59_600)).toBe("1m 00s");
    expect(formatDuration(4_200)).toBe("4s");
  });
});
