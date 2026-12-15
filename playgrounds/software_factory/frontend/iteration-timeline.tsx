import type { LaneId, LaneSummary } from "./types";
import { formatDuration, laneLabels } from "./data";

const order: LaneId[] = ["baseline", "md1"];
const segments = [
  { key: "tests", label: "Phase 1: writing tests", hint: "Includes MD1 check calibration in the lane with MD1." },
  { key: "build", label: "Phase 2: building against the frozen tests (hill climb)", hint: "Ends when the building agent finished; the tick marks when its suite first fully passed." },
] as const;

/** Stacked bars of each lane's wall-clock time: phase 1 (writing tests) then phase 2 (the build hill climb). */
export function IterationTimeline({ lanes }: { lanes: Partial<Record<LaneId, LaneSummary>> }) {
  const rows = order.flatMap((id) => {
    const lane = lanes[id];
    if (!lane) return [];
    const tests = lane.phases.testsMs ?? 0;
    const build = lane.phases.buildMs ?? 0;
    return [{ id, tests, build, total: tests + build, green: lane.hill.timeToMs.all }];
  });
  const max = Math.max(60_000, ...rows.map((r) => r.total));
  const minutes = max / 60_000;
  const step = minutes > 150 ? 60 : minutes > 60 ? 30 : 15;
  const ticks = Array.from({ length: Math.floor(minutes / step) + 1 }, (_, i) => i * step);
  const pct = (ms: number) => `${(ms / max) * 100}%`;
  return (
    <figure className="tdd-phases">
      <figcaption className="tdd-climb-title">Time per lane</figcaption>
      <div className="tdd-phase-chart" role="img" aria-label={rows.map((r) => `${laneLabels[r.id]}: phase 1 ${formatDuration(r.tests)}, phase 2 ${formatDuration(r.build)}, total ${formatDuration(r.total)}`).join("; ")}>
        {rows.map((r) => (
          <div key={r.id} className={`tdd-phase-row tdd-phase-${r.id}`}>
            <span className="tdd-phase-lane">{laneLabels[r.id]}</span>
            <div className="tdd-phase-track">
              <span className="tdd-phase-seg" data-seg="tests" style={{ width: pct(r.tests) }} title={`Phase 1: ${formatDuration(r.tests)}`}>{r.tests / max > 0.12 && formatDuration(r.tests)}</span>
              <span className="tdd-phase-seg" data-seg="build" style={{ width: pct(r.build) }} title={`Phase 2: ${formatDuration(r.build)}`}>{r.build / max > 0.12 && formatDuration(r.build)}</span>
              {r.green != null && <i className="tdd-phase-green" style={{ left: pct(r.tests + r.green) }} title={`Own suite fully green at ${formatDuration(r.green)} into phase 2`} />}
            </div>
            <span className="tdd-phase-total">{formatDuration(r.total)}</span>
          </div>
        ))}
        <div className="tdd-phase-axis">
          <span />
          <div className="tdd-phase-ticks">{ticks.map((m) => <span key={m} style={{ left: pct(m * 60_000) }}>{m}m</span>)}</div>
          <span />
        </div>
      </div>
      <div className="tdd-legend">
        {segments.map((s) => <span key={s.key} className={`tdd-phase-key tdd-phase-key-${s.key}`} title={s.hint}>{s.label}</span>)}
        <span className="tdd-phase-key tdd-phase-key-green">Own suite first fully green</span>
      </div>
      <table className="tdd-scorecard">
        <thead><tr><th scope="col">Time</th>{rows.map((r) => <th scope="col" key={r.id} className={`tdd-col-${r.id}`}>{laneLabels[r.id]}</th>)}</tr></thead>
        <tbody>
          <tr><th scope="row">Phase 1: writing tests<small>{segments[0].hint}</small></th>{rows.map((r) => <td key={r.id}>{formatDuration(r.tests)}</td>)}</tr>
          <tr><th scope="row">Phase 2: build (hill climb)</th>{rows.map((r) => <td key={r.id}>{formatDuration(r.build)}</td>)}</tr>
          <tr><th scope="row">Phase 2 time to green</th>{rows.map((r) => <td key={r.id}>{formatDuration(r.green)}</td>)}</tr>
          <tr><th scope="row">Total</th>{rows.map((r) => <td key={r.id}><b>{formatDuration(r.total)}</b></td>)}</tr>
        </tbody>
      </table>
    </figure>
  );
}
