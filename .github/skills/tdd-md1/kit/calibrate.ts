// Calibrate an MD1 check: it must accept every conforming fixture and reject every violating one.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { runCheck, runChecks, type CheckInput, type Md1Check, type PassRule } from "./checks";

export interface Fixture extends CheckInput {
  name: string;
  /** "pass": conforms to the requirement. "fail": violates it (negative example or UI mutant). */
  expect: "pass" | "fail";
  /** What makes this fixture conform or violate; keep it specific. */
  why: string;
}

export interface CalibrationReport {
  id: string;
  version: number;
  requirements: string[];
  calibrated: boolean;
  minMargin: number;
  fixtures: { name: string; expect: "pass" | "fail"; why: string; pass: boolean; value: number; margin: number; correct: boolean }[];
  /** How high the check sets the bar: its threshold and how strongly the passing fixtures pass. */
  bar: { threshold: number | null; weakestPass: number | null; ok: boolean; issues: string[]; lowerBarReason?: string };
  /** Ids of the batch this check was calibrated in, if any (must match how tests assert it). */
  batch?: string[];
  model: string;
  at: string;
}

export interface CalibrateOptions {
  minMargin?: number;
  outDir?: string;
  concurrency?: number;
  /** Lowest allowed threshold on the 0..1 pass side. Default 0.7. */
  minThreshold?: number;
  /** Every passing fixture must reach this strength on the pass side. Default 0.85. */
  minPassValue?: number;
  /** Why this check may set a lower bar (recorded in the report). Without it a low bar fails calibration. */
  lowerBarReason?: string;
  /**
   * The exact list of checks this one is asserted with (`assertMd1All([...])`, same order, including
   * this check). Batching can change answers, so a batched check must be calibrated in its batch.
   */
  batch?: Md1Check[];
}

/** Threshold and fixture strength on a 0..1 scale where higher always means "more clearly passes". */
function passSide(rule: PassRule): { threshold: number; strength: (value: number) => number } | null {
  if ("noulAtLeast" in rule) return { threshold: rule.noulAtLeast, strength: (v) => v };
  if ("noulAtMost" in rule) return { threshold: 1 - rule.noulAtMost, strength: (v) => 1 - v };
  if ("choiceIn" in rule) return { threshold: rule.minProbability, strength: (v) => v };
  return null; // score scales are check-specific
}

/**
 * A check is calibrated when every fixture is classified correctly with at least `minMargin`
 * distance from the threshold, and the check sets a high bar: threshold at least `minThreshold`
 * and every passing fixture at least `minPassValue` (unless `lowerBarReason` explains why not).
 * Needs at least one passing and one failing fixture.
 */
export async function calibrate(
  check: Md1Check,
  fixtures: Fixture[],
  { minMargin = 0.1, outDir = join(process.cwd(), "tests", "md1", "calibration"), concurrency = 6, minThreshold = 0.7, minPassValue = 0.85, lowerBarReason, batch }: CalibrateOptions = {},
): Promise<CalibrationReport> {
  if (batch && !batch.some((c) => c.id === check.id)) throw new Error(`The batch for ${check.id} must include ${check.id} itself.`);
  if (!fixtures.some((f) => f.expect === "pass") || !fixtures.some((f) => f.expect === "fail")) {
    throw new Error(`Calibration for ${check.id} needs both passing and failing fixtures.`);
  }
  const results = new Array<Awaited<ReturnType<typeof runCheck>>>(fixtures.length);
  let next = 0;
  // Fixtures are independent calls, so run a few at a time.
  await Promise.all(
    Array.from({ length: Math.min(concurrency, fixtures.length) }, async () => {
      while (next < fixtures.length) {
        const index = next++;
        results[index] = batch ? (await runChecks(batch, fixtures[index], false)).find((r) => r.id === check.id)! : await runCheck(check, fixtures[index], false);
      }
    }),
  );
  const model = results[0]?.model ?? "";
  const rows = fixtures.map((fixture, index) => {
    const result = results[index];
    const correct = result.pass === (fixture.expect === "pass") && Math.abs(result.margin) >= minMargin;
    return { name: fixture.name, expect: fixture.expect, why: fixture.why, pass: result.pass, value: result.value, margin: result.margin, correct };
  });
  // A check can separate its fixtures and still set a low bar: a low threshold, or "good" fixtures
  // that only just pass. Either lets a mediocre build go green.
  const side = passSide(check.pass);
  const issues: string[] = [];
  let weakestPass: number | null = null;
  if (side) {
    if (side.threshold < minThreshold) issues.push(`threshold ${side.threshold.toFixed(2)} is below ${minThreshold}`);
    const strengths = rows.filter((r) => r.expect === "pass").map((r) => side.strength(r.value));
    weakestPass = Math.min(...strengths);
    if (weakestPass < minPassValue) issues.push(`weakest passing fixture scores ${weakestPass.toFixed(2)}, below ${minPassValue}: use a clearly strong example or fix the question`);
  }
  const bar = { threshold: side?.threshold ?? null, weakestPass, ok: issues.length === 0 || !!lowerBarReason, issues, ...(lowerBarReason ? { lowerBarReason } : {}) };
  const report: CalibrationReport = {
    id: check.id,
    version: check.version,
    requirements: check.requirements,
    calibrated: rows.every((row) => row.correct) && bar.ok,
    minMargin,
    fixtures: rows,
    bar,
    ...(batch ? { batch: batch.map((c) => c.id) } : {}),
    model,
    at: new Date().toISOString(),
  };
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, `${check.id}.json`), `${JSON.stringify(report, null, 2)}\n`);
  return report;
}
