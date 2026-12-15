// Frozen MD1 checks: a versioned question plus a code-owned pass rule.
import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { ask, md1Dir, type Answer, type Question } from "./md1";

export type PassRule =
  | { noulAtLeast: number }
  | { noulAtMost: number }
  | { choiceIn: string[]; minProbability: number }
  | { scoreAtLeast: number };

export interface Md1Check {
  /** Stable id, for example "hud-legible". */
  id: string;
  /** Plan areas or requirement ids this check covers (free-form tags). */
  requirements: string[];
  /** Bump whenever question text, criteria, rule, or capture changes; requires re-calibration. */
  version: number;
  question: Question;
  pass: PassRule;
}

export interface CheckInput {
  state: unknown;
  images?: Buffer[];
}

export interface CheckResult {
  id: string;
  version: number;
  pass: boolean;
  /** Probability mass behind the passing side (noul p, accepted-choice mass, or score). */
  value: number;
  margin: number;
  answer: Answer;
  latencyMs: number;
  cached: boolean;
  model: string;
}

export const defineCheck = (check: Md1Check) => check;

export function evaluate(rule: PassRule, answer: Answer): { pass: boolean; value: number; margin: number } {
  if ("noulAtLeast" in rule || "noulAtMost" in rule) {
    if (answer.type !== "noul") throw new Error("Noul rule needs a noul answer.");
    if ("noulAtLeast" in rule) return { pass: answer.noul >= rule.noulAtLeast, value: answer.noul, margin: answer.noul - rule.noulAtLeast };
    return { pass: answer.noul <= rule.noulAtMost, value: answer.noul, margin: rule.noulAtMost - answer.noul };
  }
  if ("choiceIn" in rule) {
    if (answer.type !== "choice") throw new Error("Choice rule needs a choice answer.");
    const mass = rule.choiceIn.reduce((sum, key) => sum + (answer.probabilities[key] ?? 0), 0);
    return { pass: mass >= rule.minProbability, value: mass, margin: mass - rule.minProbability };
  }
  if (answer.type !== "score") throw new Error("Score rule needs a score answer.");
  return { pass: answer.score >= rule.scoreAtLeast, value: answer.score, margin: answer.score - rule.scoreAtLeast };
}

export async function runCheck(check: Md1Check, input: CheckInput, record = true): Promise<CheckResult> {
  const response = await ask({ state: input.state, images: input.images, questions: { [check.id]: check.question }, label: check.id });
  const answer = response.answers[check.id];
  const outcome = evaluate(check.pass, answer);
  const result = { id: check.id, version: check.version, ...outcome, answer, latencyMs: response.latencyMs, cached: response.cached, model: response.model };
  if (record) {
    mkdirSync(md1Dir(), { recursive: true });
    appendFileSync(join(md1Dir(), "results.jsonl"), `${JSON.stringify({ at: new Date().toISOString(), requirements: check.requirements, ...result })}\n`);
  }
  return result;
}

/**
 * A failure message the implementer can act on: what the check looked at, what MD1 found (in the
 * check's own words), and what a pass needs. Rich criteria text is therefore the feedback.
 */
export function describeFailure(check: Md1Check, result: CheckResult): string {
  const q = check.question;
  const criteria = q.criteria as Record<string, string>;
  const looked = q.instructions.replace(/\s+/g, " ").trim();
  const lines = [`MD1 check ${check.id} v${check.version} failed (${check.requirements.join(", ")}).`, `  Looked at: ${looked.length > 220 ? `${looked.slice(0, 217)}...` : looked}`];
  const answer = result.answer;
  if (answer.type === "noul") {
    const rule = check.pass as { noulAtLeast?: number; noulAtMost?: number };
    const wantTrue = rule.noulAtLeast !== undefined;
    const found = answer.noul >= 0.5 ? "true" : "false";
    lines.push(`  MD1 found (p(true)=${answer.noul.toFixed(2)}): ${criteria[found]}`);
    lines.push(`  Needed: ${criteria[wantTrue ? "true" : "false"]} (p(true) ${wantTrue ? `>= ${rule.noulAtLeast}` : `<= ${rule.noulAtMost}`})`);
  } else {
    const ranked = Object.entries(answer.probabilities).sort((x, y) => y[1] - x[1]);
    const [top, p] = ranked[0] ?? ["?", 0];
    lines.push(`  MD1 found "${top}" (p=${p.toFixed(2)}): ${criteria[top] ?? ""}`);
    if ("choiceIn" in check.pass) {
      const accepted = check.pass.choiceIn;
      lines.push(`  Needed: ${accepted.map((k) => `"${k}": ${criteria[k]}`).join(" OR ")} (p >= ${check.pass.minProbability}; now ${result.value.toFixed(2)})`);
    } else if ("scoreAtLeast" in check.pass) {
      lines.push(`  Needed: score >= ${check.pass.scoreAtLeast} (now ${result.value.toFixed(2)})`);
    }
    const others = ranked.slice(1).filter(([, q2]) => q2 >= 0.1);
    if (others.length) lines.push(`  Also possible: ${others.map(([k, q2]) => `"${k}" (p=${q2.toFixed(2)}): ${criteria[k] ?? ""}`).join("; ")}`);
  }
  return lines.join("\n");
}

/** Throws a diagnostic error when the check fails; use inside any test runner. */
export async function assertMd1(check: Md1Check, input: CheckInput): Promise<CheckResult> {
  const result = await runCheck(check, input);
  if (!result.pass) throw new Error(describeFailure(check, result));
  return result;
}

/**
 * Evaluate several checks that share the same evidence in one MD1 call. Faster than one call per
 * check, so the build loop can afford to run MD1 checks on every iteration.
 */
export async function runChecks(checks: Md1Check[], input: CheckInput, record = true): Promise<CheckResult[]> {
  const ids = checks.map((c) => c.id);
  if (new Set(ids).size !== ids.length) throw new Error(`Duplicate check ids in batch: ${ids.join(", ")}`);
  const response = await ask({
    state: input.state,
    images: input.images,
    questions: Object.fromEntries(checks.map((c) => [c.id, c.question])),
    label: ids.join("+"),
  });
  return checks.map((check) => {
    const answer = response.answers[check.id];
    const result = { id: check.id, version: check.version, ...evaluate(check.pass, answer), answer, latencyMs: response.latencyMs, cached: response.cached, model: response.model };
    if (record) {
      mkdirSync(md1Dir(), { recursive: true });
      appendFileSync(join(md1Dir(), "results.jsonl"), `${JSON.stringify({ at: new Date().toISOString(), requirements: check.requirements, batch: ids, ...result })}\n`);
    }
    return result;
  });
}

/** Batched assertMd1: throws one error listing every failing check. */
export async function assertMd1All(checks: Md1Check[], input: CheckInput): Promise<CheckResult[]> {
  const results = await runChecks(checks, input);
  const failures = results.flatMap((result, i) => (result.pass ? [] : [describeFailure(checks[i], result)]));
  if (failures.length) throw new Error(failures.join("\n"));
  return results;
}
