import type { LaneId, SubdemoData } from "./types";
import { acceptanceRate, formatDuration, judgedRate, laneLabels } from "./data";

const pct = (v: number | null) => (v == null ? "—" : `${Math.round(v * 100)}%`);

type Row = { label: string; hint?: string; value: (lane: LaneId) => string; better?: (a: number | null, b: number | null) => LaneId | null; raw?: (lane: LaneId) => number | null };

const higher = (md1: number | null, base: number | null) => (md1 == null || base == null || md1 === base ? null : md1 > base ? "md1" : "baseline");
const lower = (md1: number | null, base: number | null) => (md1 == null || base == null || md1 === base ? null : md1 < base ? "md1" : "baseline");

export function Scorecard({ subdemo, compact = false }: { subdemo: SubdemoData; compact?: boolean }) {
  const lane = (id: LaneId) => subdemo.lanes[id];
  const rows: Row[] = [
    { label: "Hidden acceptance suite", hint: "Code checks authored before either lane ran; neither lane saw them.", raw: (id) => acceptanceRate(lane(id)), value: (id) => lane(id)?.acceptance ? `${lane(id)!.acceptance!.passed}/${lane(id)!.acceptance!.total}` : "—", better: higher },
    { label: "Judged requirement fit", hint: "Claude Opus 5.5, blind, both A/B orders; pass = 1, partial = ½.", raw: (id) => judgedRate(subdemo, id), value: (id) => pct(judgedRate(subdemo, id)), better: higher },
    { label: "Phase 2 time to green", hint: "Wall-clock from build start until the frozen suite first fully passed.", raw: (id) => lane(id)?.timeToGreenMs ?? null, value: (id) => (lane(id)?.timeToGreenMs != null ? formatDuration(lane(id)!.timeToGreenMs) : lane(id)?.final ? "not green" : "—"), better: lower },
    { label: "Phase 2 total time", raw: (id) => lane(id)?.phases.buildMs ?? null, value: (id) => formatDuration(lane(id)?.phases.buildMs), better: lower },
    { label: "Phase 1 test-writing time", hint: "Includes MD1 check calibration in the lane with MD1.", raw: (id) => lane(id)?.phases.testsMs ?? null, value: (id) => formatDuration(lane(id)?.phases.testsMs) },
    { label: "Final suite", value: (id) => (lane(id)?.final ? `${lane(id)!.final!.passed}/${lane(id)!.final!.passed + lane(id)!.final!.failed} passing` : "—") },
    { label: "Tests written", value: (id) => { const t = lane(id)?.tests; return t ? `${t.total} (${Object.entries(t.byTier).map(([k, v]) => `${k} ${v}`).join(", ")})` : "—"; } },
    { label: "Phase 2 test runs per hour", hint: "How many hill-climb attempts the build loop could afford.", raw: (id) => lane(id)?.hill?.runsPerHour ?? null, value: (id) => { const h = lane(id)?.hill; return h?.runsPerHour == null ? "—" : `${h.runsPerHour.toFixed(1)} (${h.runs} runs)`; }, better: higher },
    { label: "Mean full-suite run", raw: (id) => lane(id)?.meanSuiteMs ?? null, value: (id) => formatDuration(lane(id)?.meanSuiteMs) },
    { label: "MD1 calls (live / cached)", value: (id) => { const m = lane(id)?.md1; return m && m.calls ? `${m.live} / ${m.cached} · ${m.meanLatencyMs ?? "—"} ms avg` : "—"; } },
    { label: "Calibrated MD1 checks", value: (id) => { const m = lane(id)?.md1; return m && m.checks ? `${m.calibrated}/${m.checks}` : "—"; } },
  ];
  const shown = compact ? rows.slice(0, 4) : rows;
  return (
    <table className="tdd-scorecard">
      <thead><tr><th scope="col">Metric</th>{(["baseline", "md1"] as LaneId[]).map((id) => <th scope="col" key={id} className={`tdd-col-${id}`}>{laneLabels[id]}</th>)}</tr></thead>
      <tbody>
        {shown.map((row) => {
          const winner = row.better && row.raw ? row.better(row.raw("md1"), row.raw("baseline")) : null;
          return (
            <tr key={row.label}>
              <th scope="row">{row.label}{row.hint && !compact && <small>{row.hint}</small>}</th>
              {(["baseline", "md1"] as LaneId[]).map((id) => <td key={id} data-winner={winner === id || undefined}>{row.value(id)}</td>)}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
