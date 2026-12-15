import raw from "./data.json";
import type { CalibrationReport, CalibrationRow, CalibrationView, LaneId, LaneSummary, SubdemoData, TddData } from "./types";

export const tddData = raw as TddData;

export const laneLabels: Record<LaneId, string> = { baseline: "TDD without MD1", md1: "TDD with MD1" };
/** What each lane checks with, for captions. */
export const laneMethods: Record<LaneId, string> = { baseline: "code tests + agent checks", md1: "code tests + MD1 checks" };

export function getSubdemo(slug: string): SubdemoData | undefined {
  return tddData.subdemos.find((s) => s.slug === slug);
}

/** A desktop in-play screenshot of the featured Software Factory build, for the catalog preview. */
export function factoryPreviewShot(slug = "game-3d", names = ["meadow", "pickup", "start"]) {
  const shots = getSubdemo(slug)?.lanes.md1?.shots.filter((shot) => shot.viewport.startsWith("1280")) ?? [];
  return names.map((name) => shots.find((shot) => shot.name === name)).find(Boolean)?.src ?? shots[0]?.src;
}

export function formatDuration(ms: number | null | undefined) {
  if (ms == null) return "—";
  const total = Math.round(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return minutes ? `${minutes}m ${seconds.toString().padStart(2, "0")}s` : `${seconds}s`;
}

export function acceptanceRate(lane: LaneSummary | undefined) {
  return lane?.acceptance?.total ? lane.acceptance.passed / lane.acceptance.total : null;
}

/** Mean judged score (pass = 1, partial = 0.5) across checklist items, from the judge's two orders. */
export function judgedRate(subdemo: SubdemoData, lane: LaneId) {
  const items = subdemo.judge?.items ?? [];
  return items.length ? items.reduce((sum, item) => sum + item[lane], 0) / items.length : null;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/**
 * One display shape for every calibration report a lane's kit wrote. Kits wrote several layouts over time:
 * checks (fixtures with a value and margin), quizzes (an accuracy against `minAccuracy` or `threshold`) and
 * pairwise comparisons (a candidate win probability), with cases as a list or keyed by name, under
 * `fixtures`, `cases`, `rows`, or at the top level. Anything without values is shown as a note.
 */
export function calibrationView(report: CalibrationReport): CalibrationView {
  const calibrated = report.calibrated === true;
  const requirements = Array.isArray(report.requirements) ? report.requirements.map(String) : [];
  const version = num(report.version);
  const parts = [version !== null ? `v${version}` : null, requirements.length ? requirements.join(", ") : null];
  const minAccuracy = num(report.minAccuracy) ?? num(report.threshold) ?? num(report.floorMin);
  const expectMap = isObject(report.expect) ? report.expect : {};
  const source = [report.fixtures, report.cases, report.rows].find((v) => Array.isArray(v) || isObject(v)) ?? report;
  const items: [string, Record<string, unknown>][] = Array.isArray(source)
    ? source.filter(isObject).map((item, i) => [String(item.name ?? `case ${i + 1}`), item])
    : Object.entries(source).filter((entry): entry is [string, Record<string, unknown>] => isObject(entry[1]));
  const rows: CalibrationRow[] = [];
  let pairwise = false;
  for (const [name, item] of items) {
    const winProbability = num(item.candidate);
    const value = num(item.value) ?? num(item.accuracy) ?? winProbability;
    if (value === null) continue;
    const declared = item.expect ?? expectMap[name];
    // Without a declared expectation, read the candidate (the name before "Vs"/"Beats"): a strong, rich or
    // finished reference should win; a generic or plain one, or a parity pair ("par:"), should not.
    const expect: "pass" | "fail" =
      typeof item.shouldWin === "boolean" ? (item.shouldWin ? "pass" : "fail")
      : declared === "pass" || declared === "win" ? "pass"
      : declared === "fail" || declared === "no win" ? "fail"
      : /^par[:_-]/i.test(name) ? "fail"
      : /strong|rich|finished|polished|clear|good|great/i.test(name.split(/vs|beats/i)[0]) ? "pass" : "fail";
    const margin = num(item.margin);
    const threshold = margin !== null ? value - margin : winProbability !== null ? 0.5 : minAccuracy ?? 0.5;
    const passed = typeof item.wins === "boolean" ? item.wins : value >= threshold;
    const correct = typeof item.correct === "boolean" ? item.correct : passed === (expect === "pass");
    if (winProbability !== null) pairwise = true;
    const why = typeof item.why === "string" ? item.why : item.consistent === false ? "orders disagreed" : undefined;
    rows.push({ name, expect, value, threshold, correct, why });
  }
  if (num(report.minAccuracy) !== null || report.kind === "quiz") parts.push(`quiz${minAccuracy !== null ? ` · min accuracy ${minAccuracy}` : ""}`);
  if (pairwise) parts.push("pairwise, both orders");
  const note = rows.length ? undefined : typeof report.note === "string" ? report.note : "No per-fixture values in this report.";
  return { id: report.id, calibrated, subtitle: parts.filter(Boolean).join(" · "), rows, note };
}

export function requirementIds(markdown: string) {
  return [...markdown.matchAll(/^(\d+)\.\s+(.+(?:\n\s{3,}.+)*)/gm)].map((m) => ({ id: `R${m[1]}`, text: m[2].replace(/\s+/g, " ").trim() }));
}
