// Two judgment patterns built on ask(): comprehension quizzes scored against answers code knows, and
// pairwise comparisons asked in both orders.
import { createHash } from "node:crypto";
import { type Criteria, ask } from "./md1";

export interface QuizItem {
  id: string;
  /** What MD1 should answer from the evidence, for example "What kind of line connects Checkout to Payments?". */
  question: string;
  /** Option key -> description. Distractors should be plausible: real neighbours, real kinds. */
  options: Criteria;
  /** The correct option key, known to code (from data, state, or the graph). */
  answer: string;
  images?: Buffer[];
  state?: unknown;
}

export interface QuizAnswer {
  id: string;
  question: string;
  answer: string;
  chosen: string;
  probability: number;
  correct: boolean;
}

export interface QuizResult {
  accuracy: number;
  answers: QuizAnswer[];
}

/**
 * Ask each item as a choice and score it against the known answer. Items that share the same images and
 * state are asked in one call. MD1 is the reader: accuracy measures how well the evidence conveys the facts.
 */
export async function quiz(items: QuizItem[], label = "quiz"): Promise<QuizResult> {
  const groups = new Map<string, QuizItem[]>();
  for (const item of items) {
    const hash = createHash("sha256").update(JSON.stringify(item.state ?? null));
    for (const image of item.images ?? []) hash.update(image);
    const key = hash.digest("hex");
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  const answers: QuizAnswer[] = [];
  for (const group of groups.values()) {
    const response = await ask({
      label,
      images: group[0].images,
      state: group[0].state ?? {},
      questions: Object.fromEntries(group.map((item) => [item.id, { type: "choice" as const, instructions: item.question, criteria: item.options }])),
    });
    for (const item of group) {
      const a = response.answers[item.id];
      const probabilities = a?.type === "choice" ? a.probabilities : {};
      const [chosen, probability] = Object.entries(probabilities).sort((x, y) => y[1] - x[1])[0] ?? ["?", 0];
      answers.push({ id: item.id, question: item.question, answer: item.answer, chosen, probability, correct: chosen === item.answer });
    }
  }
  return { accuracy: answers.filter((a) => a.correct).length / Math.max(1, answers.length), answers };
}

/** Fails with every wrong answer: the question, what MD1 read, and what is true. That list is the feedback. */
export function assertQuiz(result: QuizResult, items: QuizItem[], minAccuracy: number, what = "quiz") {
  if (result.accuracy >= minAccuracy) return;
  const byId = new Map(items.map((i) => [i.id, i]));
  const wrong = result.answers.filter((a) => !a.correct).map((a) => {
    const o = byId.get(a.id)?.options ?? {};
    return `  - ${a.question}\n    Read as "${a.chosen}" (p=${a.probability.toFixed(2)}): ${o[a.chosen] ?? ""}\n    Actually "${a.answer}": ${o[a.answer] ?? ""}`;
  });
  throw new Error(`${what}: ${Math.round(result.accuracy * 100)}% answered correctly, needs ${Math.round(minAccuracy * 100)}%. Misread:\n${wrong.join("\n")}`);
}

export interface CompareInput {
  /** What to compare, for example "Which game's art looks like its own game rather than a generic template?". */
  instructions: string;
  /** Description of the better side, for example "distinct palette, shapes and motifs that feel designed for this game". */
  better: string;
  /** Description of the worse side, for example "stock genre look: flat green grass, brown path, grey towers". */
  worse: string;
  candidate: Buffer;
  reference: Buffer;
  state?: unknown;
}

export interface CompareResult {
  /** Mean probability that the candidate is the better side, across both orders. */
  candidate: number;
  /** Both orders prefer the same side. A split is a tie, never a win. */
  consistent: boolean;
  wins: boolean;
  orders: { candidateFirst: number; candidateSecond: number };
}

/**
 * Pairwise judgment in both orders (position bias is real). The candidate wins only when both orders prefer
 * it with probability at least minProbability.
 */
export async function compare(input: CompareInput, minProbability = 0.6, label = "compare"): Promise<CompareResult> {
  const question = () => ({
    type: "choice" as const,
    instructions: `${input.instructions} The first image is A, the second is B.`,
    criteria: { A: `A is better: ${input.better}; B is closer to: ${input.worse}`, B: `B is better: ${input.better}; A is closer to: ${input.worse}` },
  });
  const one = await ask({ label, images: [input.candidate, input.reference], state: input.state ?? {}, questions: { pick: question() } });
  const two = await ask({ label, images: [input.reference, input.candidate], state: input.state ?? {}, questions: { pick: question() } });
  const p = (r: Awaited<ReturnType<typeof ask>>, key: string) => {
    const a = r.answers.pick;
    return a?.type === "choice" ? (a.probabilities[key] ?? 0) : 0;
  };
  const candidateFirst = p(one, "A");
  const candidateSecond = p(two, "B");
  const consistent = (candidateFirst > 0.5) === (candidateSecond > 0.5);
  return {
    candidate: (candidateFirst + candidateSecond) / 2,
    consistent,
    wins: candidateFirst >= minProbability && candidateSecond >= minProbability,
    orders: { candidateFirst, candidateSecond },
  };
}
