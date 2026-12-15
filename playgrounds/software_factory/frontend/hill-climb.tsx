import type { LaneId, LaneSummary, SubdemoData } from "./types";
import { formatDuration, laneLabels } from "./data";

const lanes: LaneId[] = ["baseline", "md1"];

type Row = { label: string; hint?: string; value: (lane: LaneSummary) => string; raw?: (lane: LaneSummary) => number | null; better?: "higher" | "lower" };

const rows: Row[] = [
  { label: "Test runs in phase 2", hint: "Every `npm run tdd`, full or narrowed.", value: (l) => `${l.hill.runs} (${l.hill.fullRuns} full, ${l.hill.narrowedRuns} narrowed)`, raw: (l) => l.hill.runs, better: "higher" },
  { label: "Runs per hour", raw: (l) => l.hill.runsPerHour, value: (l) => (l.hill.runsPerHour == null ? "—" : l.hill.runsPerHour.toFixed(1)), better: "higher" },
  { label: "Mean run duration", raw: (l) => l.hill.meanRunMs, value: (l) => formatDuration(l.hill.meanRunMs), better: "lower" },
  { label: "Time in test runs", hint: "Inside `npm run tdd`, including MD1 calls.", raw: (l) => l.hill.suiteMs ?? null, value: (l) => formatDuration(l.hill.suiteMs ?? null) },
  { label: "Time in agent journeys", hint: "The building agent checking the app itself, as each journey asks.", raw: (l) => l.hill.agentJourneyMs ?? null, value: (l) => (l.hill.agentJourneyRuns ? `${formatDuration(l.hill.agentJourneyMs ?? 0)} (${l.hill.agentJourneyRuns} runs)` : "—") },
  { label: "Share of phase 2 spent testing", raw: (l) => l.hill.testingShare, value: (l) => (l.hill.testingShare == null ? "—" : `${Math.round(l.hill.testingShare * 100)}%`) },
  { label: "Time to 50% of own suite", raw: (l) => l.hill.timeToMs.half, value: (l) => formatDuration(l.hill.timeToMs.half), better: "lower" },
  { label: "Time to 90% of own suite", raw: (l) => l.hill.timeToMs.ninety, value: (l) => formatDuration(l.hill.timeToMs.ninety), better: "lower" },
  { label: "Time to green", hint: "Each lane's own frozen suite fully passing.", raw: (l) => l.hill.timeToMs.all, value: (l) => formatDuration(l.hill.timeToMs.all), better: "lower" },
  { label: "Phase 2 total", raw: (l) => l.phases.buildMs, value: (l) => formatDuration(l.phases.buildMs), better: "lower" },
];

function winner(row: Row, subdemo: SubdemoData): LaneId | null {
  const md1 = subdemo.lanes.md1 && row.raw?.(subdemo.lanes.md1);
  const base = subdemo.lanes.baseline && row.raw?.(subdemo.lanes.baseline);
  if (!row.better || md1 == null || base == null || md1 === base) return null;
  return (row.better === "higher") === md1 > base ? "md1" : "baseline";
}

type ClimbPoint = { tMs: number; rate: number; passed: number; total: number; full: boolean };

/**
 * Each lane's phase 2 test runs: runs that covered most of its own suite (the full suite or the fast loop) give
 * the pass-rate line; every run, including small targeted ones, is a tick on the strip below.
 */
function climbSeries(lane: LaneSummary | undefined) {
  const runs = (lane?.iterations ?? []).filter((r) => r.phase === "build" && r.passed + r.failed > 0);
  const suite = Math.max(1, ...runs.map((r) => r.passed + r.failed));
  const points: ClimbPoint[] = runs.map((r) => ({ tMs: r.tMs, rate: r.passed / (r.passed + r.failed), passed: r.passed, total: r.passed + r.failed, full: !r.filtered }));
  return { line: points.filter((p) => p.total >= 0.7 * suite), ticks: points, suite };
}

const CW = 760;
const CH = 200;
const CPAD = { left: 44, right: 14, top: 14, bottom: 26 };

function ClimbChart({ subdemo }: { subdemo: SubdemoData }) {
  const series = lanes.map((id) => ({ id, lane: subdemo.lanes[id], ...climbSeries(subdemo.lanes[id]) }));
  const end = Math.max(60_000, ...series.map((s) => s.lane?.phases.buildMs ?? 0), ...series.flatMap((s) => s.ticks.map((p) => p.tMs)));
  const minutes = end / 60_000;
  const step = minutes > 90 ? 30 : minutes > 40 ? 15 : 10;
  // Fit the y-axis to the climb (in 25% steps) so the movement fills the chart.
  const lowest = Math.min(1, ...series.flatMap((s) => s.line.map((p) => p.rate)));
  const floor = Math.min(0.75, Math.floor(lowest * 4) / 4);
  const yTicks = Array.from({ length: Math.round((1 - floor) / 0.05) + 1 }, (_, i) => floor + i * 0.05).filter((v) => Math.round(v * 100) % (1 - floor <= 0.25 ? 5 : 1 - floor <= 0.5 ? 10 : 25) === 0);
  const plotBottom = CH - CPAD.bottom;
  const px = (t: number) => CPAD.left + (t / end) * (CW - CPAD.left - CPAD.right);
  const py = (v: number) => CPAD.top + ((1 - v) / (1 - floor)) * (plotBottom - CPAD.top);
  const pct = (t: number) => `${(t / end) * 100}%`;
  return (
    <figure className="tdd-climb">
      <figcaption className="tdd-climb-title">Own suite passing during phase 2</figcaption>
      <svg viewBox={`0 0 ${CW} ${CH}`} role="img" aria-label="Share of each lane's own frozen suite passing over phase 2">
        {yTicks.map((v) => (
          <g key={v}>
            <line x1={CPAD.left} x2={CW - CPAD.right} y1={py(v)} y2={py(v)} className="tdd-grid" />
            <text x={CPAD.left - 8} y={py(v) + 4} textAnchor="end">{Math.round(v * 100)}%</text>
          </g>
        ))}
        {Array.from({ length: Math.floor(minutes / step) + 1 }, (_, i) => i * step).map((m) => (
          <text key={m} x={px(m * 60_000)} y={plotBottom + 18} textAnchor="middle">{m}m</text>
        ))}
        {series.map(({ id, line }) => (
          <g key={id} className={`tdd-series tdd-series-${id}`}>
            <polyline points={line.map((p) => `${px(p.tMs)},${py(p.rate)}`).join(" ")} />
            {line.map((p, i) => (
              <circle key={i} cx={px(p.tMs)} cy={py(p.rate)} r={4}>
                <title>{`${laneLabels[id]} at ${formatDuration(p.tMs)}: ${p.passed}/${p.total} passing${p.full ? "" : " (fast loop)"}`}</title>
              </circle>
            ))}
          </g>
        ))}
      </svg>
      <div className="tdd-runs" style={{ paddingLeft: `${(CPAD.left / CW) * 100}%`, paddingRight: `${(CPAD.right / CW) * 100}%` }}>
        <span className="tdd-runs-caption">Every test run</span>
        {series.map(({ id, ticks }) => (
          <div key={id} className={`tdd-runs-row tdd-runs-${id}`} aria-label={`${laneLabels[id]}: ${ticks.length} test runs`}>
            {ticks.map((p, j) => (
              <i key={j} style={{ left: pct(p.tMs) }} data-broad={p.total >= 0.7 * Math.max(1, ...ticks.map((q) => q.total))} title={`${laneLabels[id]} test run at ${formatDuration(p.tMs)}: ${p.passed}/${p.total} passing`} />
            ))}
          </div>
        ))}
      </div>
      <div className="tdd-legend">
        {series.map(({ id, ticks, lane }) => (
          <span key={id} className={`tdd-legend-${id}`}>{laneLabels[id]} · {ticks.length} test runs{lane?.hill.timeToMs.all != null ? ` · green at ${formatDuration(lane.hill.timeToMs.all)}` : ""}</span>
        ))}
      </div>
    </figure>
  );
}

/** How each lane's phase 2 build loop climbed: how often it could test, and how fast quality rose. */
export function HillClimbPanel({ subdemo }: { subdemo: SubdemoData }) {
  return (
    <div className="tdd-hill">
      <p className="tdd-hint">Phase 2 is a hill climb: change the app, run the frozen suite, read the failures, repeat. The line is the share of each lane&apos;s own suite passing after each broad run (full suite or fast loop); the strip below marks every test run, including small targeted ones. The two suites differ, so compare the shape and pace of each climb, not the heights.</p>
      <ClimbChart subdemo={subdemo} />
      <table className="tdd-scorecard">
        <thead><tr><th scope="col">Build loop</th>{lanes.map((id) => <th scope="col" key={id} className={`tdd-col-${id}`}>{laneLabels[id]}</th>)}</tr></thead>
        <tbody>
          {rows.map((row) => {
            const win = winner(row, subdemo);
            return (
              <tr key={row.label}>
                <th scope="row">{row.label}{row.hint && <small>{row.hint}</small>}</th>
                {lanes.map((id) => <td key={id} data-winner={win === id || undefined}>{subdemo.lanes[id] ? row.value(subdemo.lanes[id]!) : "—"}</td>)}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
