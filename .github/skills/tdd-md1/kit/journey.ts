// MD1-driven journeys: MD1 picks the next action from a code-defined set; code verifies the outcome.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ask, md1Dir } from "./md1";

export interface JourneyAction {
  /** What the action does, written for the model ("Press ArrowLeft to turn the player left"). */
  description: string;
  run: () => Promise<void>;
}

export interface JourneyOptions {
  id: string;
  goal: string;
  /** Current observation: a screenshot plus compact code-derived state (never secrets). */
  observe: () => Promise<{ image: Buffer; state: unknown }>;
  /** Code-owned success check. The journey never trusts the model's opinion that it is done. */
  done: () => Promise<boolean>;
  actions: Record<string, JourneyAction>;
  maxSteps: number;
  /** Minimum probability for the chosen action; below this the journey stops as "uncertain". */
  minConfidence?: number;
  /** Keep every observed screenshot in `result.frames`, so a story test can run MD1 checks on key moments. */
  keepFrames?: boolean;
}

export interface JourneyStep {
  step: number;
  action: string;
  probability: number;
  latencyMs: number;
  cached: boolean;
}

export interface JourneyResult {
  id: string;
  success: boolean;
  reason: "done" | "max_steps" | "uncertain";
  steps: JourneyStep[];
  /** The observed state before each step, plus the final state: the trajectory a story test asserts on. */
  trace: unknown[];
  /** Screenshots matching `trace`, when `keepFrames` is set. Not written to the journey log. */
  frames?: Buffer[];
}

export async function md1Journey(options: JourneyOptions): Promise<JourneyResult> {
  const steps: JourneyStep[] = [];
  const trace: unknown[] = [];
  const frames: Buffer[] = [];
  const minConfidence = options.minConfidence ?? 0.4;
  const criteria = Object.fromEntries(Object.entries(options.actions).map(([key, action]) => [key, action.description]));
  let reason: JourneyResult["reason"] = "max_steps";
  for (let step = 0; step < options.maxSteps; step++) {
    if (await options.done()) {
      reason = "done";
      break;
    }
    const observation = await options.observe();
    trace.push(observation.state);
    if (options.keepFrames) frames.push(observation.image);
    const response = await ask({
      label: `${options.id}#${step}`,
      images: [observation.image],
      state: { goal: options.goal, observation: observation.state, previous_actions: steps.slice(-6).map((s) => s.action) },
      questions: {
        next: {
          type: "choice",
          instructions: "Look at the screenshot and state.observation. Which single action best makes progress toward state.goal right now?",
          criteria,
        },
      },
    });
    const answer = response.answers.next;
    if (answer.type !== "choice") throw new Error("Journey expected a choice answer.");
    const probability = answer.probabilities[answer.choice] ?? 0;
    steps.push({ step, action: answer.choice, probability, latencyMs: response.latencyMs, cached: response.cached });
    if (probability < minConfidence) {
      reason = "uncertain";
      break;
    }
    await options.actions[answer.choice].run();
  }
  if (reason === "max_steps" && (await options.done())) reason = "done";
  const last = await options.observe();
  trace.push(last.state);
  if (options.keepFrames) frames.push(last.image);
  const result: JourneyResult = { id: options.id, success: reason === "done", reason, steps, trace, ...(options.keepFrames ? { frames } : {}) };
  const dir = join(md1Dir(), "journeys");
  mkdirSync(dir, { recursive: true });
  const log = { ...result, frames: undefined };
  writeFileSync(join(dir, `${options.id}.json`), `${JSON.stringify(log, null, 2)}\n`);
  return result;
}
