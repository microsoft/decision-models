export type LaneId = "baseline" | "md1";
export type Tier = "T0" | "T1" | "T2" | "T3" | "calibration" | "agent";

/** Finer kind of a test for the demo's test list; older published data has none. */
export type TestKind = "unit" | "code" | "md1-check" | "md1-quiz" | "md1-compare" | "md1-moment" | "md1-journey" | "agent-journey" | "calibration";

export type TestEntry = { file: string; title: string; tier: Tier; kind?: TestKind; slow?: boolean };

export type Iteration = {
  phase: "tests" | "build";
  /** When the run finished, relative to the start of its phase. */
  tMs: number;
  durationMs: number;
  passed: number;
  failed: number;
  filtered: boolean;
  md1Calls: number;
  md1Cached: number;
  tampered: boolean;
};

export type HillClimb = {
  /** Every `npm run tdd` during phase 2, including narrowed runs. */
  runs: number;
  fullRuns: number;
  narrowedRuns: number;
  meanRunMs: number | null;
  /** Share of phase 2 wall-clock spent inside test runs. */
  testingShare: number | null;
  runsPerHour: number | null;
  /** Earliest finish of a full run reaching 50%, 90%, and 100% of the lane's own suite. */
  timeToMs: { half: number | null; ninety: number | null; all: number | null };
  /** Phase 2 time inside `npm run tdd` runs. */
  suiteMs?: number;
  /** Phase 2 time the building agent spent carrying out agent journeys. */
  agentJourneyMs?: number;
  agentJourneyRuns?: number;
};

/** A phase 2 snapshot scored on yardsticks shared by both lanes. */
export type LearningPoint = {
  iteration: number;
  /** 1-based position among phase 2 test runs. */
  buildRun: number;
  tMs: number;
  filtered: boolean;
  ownRate: number | null;
  hiddenRate: number | null;
  /** Blind absolute checklist score, pass = 1, partial = ½. */
  judgedFit: number | null;
  /** Blind absolute overall quality, 1–10. Finer-grained than the checklist once both lanes pass it. */
  quality: number | null;
  note: string | null;
};

export type Shot = { name: string; label: string; viewport: string; file: string; src: string };

export type AcceptanceResult = { title: string; status: "passed" | "failed"; error: string | null };

export type LaneSummary = {
  lane: LaneId;
  /** Run id, for example "md1-s2": lane plus seed. */
  runId: string;
  seed: number;
  skillVersion: string | null;
  appUrl: string;
  testsUrl: string;
  phases: { testsMs: number | null; buildMs: number | null };
  iterations: Iteration[];
  hill: HillClimb;
  learning: LearningPoint[] | null;
  final: Iteration | null;
  timeToGreenMs: number | null;
  meanSuiteMs: number | null;
  tests: { total: number; byTier: Partial<Record<Tier, number>>; list: TestEntry[] };
  coverage: { id: string; tier: string | null; tests: number }[];
  md1: { calls: number; live: number; cached: number; meanLatencyMs: number | null; checks: number; calibrated: number };
  acceptance: { passed: number; total: number; results: AcceptanceResult[] } | null;
  shots: Shot[];
  journeys: number;
  /** Agent journeys (TDD without MD1): how often each was carried out and its last verdict. */
  agentJourneys?: { id: string; runs: number; totalMs: number; last: { verdict: "pass" | "fail"; evidence: string } | null }[];
  disputes: boolean;
  verified: boolean | null;
};

export type Verdict = "pass" | "partial" | "fail";
export type PreferenceKey = "visual_quality" | "requirement_fit" | "polish_and_feel" | "overall";

export type JudgeSummary = {
  judge: string;
  md1: string;
  baseline: string;
  runs: {
    order: string;
    labels: Record<"A" | "B", LaneId>;
    items: ({ id: string; evidence: string } & Partial<Record<LaneId, Verdict>>)[];
    preference: Record<PreferenceKey, number>;
    summary: Partial<Record<LaneId, string>>;
    rationale: string;
  }[];
  /** Evidence quotes the blind A/B labels; `A`/`B` record which lane each letter was in that pass. */
  items: { id: string; md1: number; baseline: number; consistent: boolean; evidence: { A: LaneId; B: LaneId; text: string }[] }[];
  preference: Record<PreferenceKey, { values: number[]; mean: number; consistent: boolean }>;
};

export type ChecklistItem = { id: string; requirement: string; check: string };

export type SubdemoData = {
  slug: string;
  title: string;
  kind: string;
  tagline: string;
  /** Caveats that affect how the results should be read. */
  notes: string[];
  /** The spec both lanes received: numbered requirements, or a free-form plan. */
  requirements: string;
  specKind: "requirements" | "plan";
  checklist: ChecklistItem[];
  lanes: Partial<Record<LaneId, LaneSummary>>;
  judge: JudgeSummary | null;
};

export type TddData = { generatedAt: string; subdemos: SubdemoData[] };

export type LaneTests = {
  sources: Record<string, string>;
  /** tests/COVERAGE.md from plan-style runs. */
  coverage?: string | null;
  /** Agent journey prompts, by id. */
  journeys?: Record<string, string>;
  matrix: { skill?: string; requirements: { id: string; text?: string; observable?: string; tier?: string; tests?: string[]; md1_checks?: string[]; justification?: string }[] } | null;
  /** Calibration reports as each lane's kit wrote them: checks, quizzes, pairwise comparisons, or other notes. */
  calibration: CalibrationReport[];
  disputes: string | null;
};

export type CalibrationReport = { id: string; calibrated?: boolean; [key: string]: unknown };

export type CalibrationRow = { name: string; expect: "pass" | "fail"; value: number; threshold: number; correct: boolean; why?: string };

export type CalibrationView = { id: string; calibrated: boolean; subtitle: string; rows: CalibrationRow[]; note?: string };
