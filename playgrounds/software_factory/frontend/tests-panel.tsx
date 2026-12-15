"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { calibrationView, formatDuration, laneLabels, laneMethods } from "./data";
import type { LaneId, LaneTests, SubdemoData, TestEntry, TestKind } from "./types";

const lanes: LaneId[] = ["baseline", "md1"];

/** Badge label and one-line meaning for each kind of test. */
export const testKinds: Record<TestKind, { label: string; hint: string }> = {
  unit: { label: "Unit", hint: "Vitest test of pure logic or of the suite's own helpers" },
  code: { label: "Code", hint: "Playwright test decided entirely by code assertions" },
  "md1-check": { label: "MD1 check", hint: "Calibrated MD1 judgment over a screenshot or crop" },
  "md1-quiz": { label: "MD1 quiz", hint: "MD1 reads the screen and answers questions code knows the answers to" },
  "md1-compare": { label: "MD1 comparison", hint: "Pairwise MD1 comparison against a built reference, in both orders" },
  "md1-moment": { label: "Key moment", hint: "A short situation set up by code, judged over several setups" },
  "md1-journey": { label: "MD1 journey", hint: "MD1 chooses actions from the screen; code decides success" },
  "agent-journey": { label: "Agent journey", hint: "Written check the building agent carried out itself with Playwright" },
  calibration: { label: "Calibration", hint: "Runs an MD1 check against good, bad and near-miss fixtures" },
};
const kindOrder = Object.keys(testKinds) as TestKind[];

export function kindOf(test: TestEntry): TestKind {
  if (test.kind) return test.kind;
  if (test.tier === "calibration") return "calibration";
  if (test.tier === "agent") return "agent-journey";
  if (test.tier === "T2") return "md1-journey";
  if (test.tier === "T1") return "md1-check";
  return test.file.startsWith("tests/unit/") ? "unit" : "code";
}

/** Title without the tags that the badges already show. */
export function cleanTitle(title: string) {
  return title.replace(/\[MD1\]\s*/g, "").replace(/\s*@slow\b/g, "").replace(/\s{2,}/g, " ").trim();
}

const fileLabel = (file: string) => file.replace(/^tests\//, "");
/** Agent journeys are one prompt file each; list them together. */
const JOURNEYS = "tests/journeys/";
const groupOf = (t: TestEntry) => (kindOf(t) === "agent-journey" ? JOURNEYS : t.file);

export function TestsPanel({ subdemo }: { subdemo: SubdemoData }) {
  const [lane, setLane] = useState<LaneId>("md1");
  const [data, setData] = useState<Partial<Record<LaneId, LaneTests>>>({});
  const [kind, setKind] = useState<TestKind | "all">("all");
  const [file, setFile] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const sourcesRef = useRef<HTMLElement>(null);
  const summary = subdemo.lanes[lane];
  useEffect(() => {
    if (!summary || data[lane]) return;
    const controller = new AbortController();
    setError(null);
    fetch(summary.testsUrl, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json();
      })
      .then((json: LaneTests) => {
        if (!controller.signal.aborted) setData((d) => ({ ...d, [lane]: json }));
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(`Could not load published tests: ${cause instanceof Error ? cause.message : "Unexpected response"}.`);
      });
    return () => controller.abort();
  }, [lane, summary, data, retry]);
  const tests = data[lane];
  const list = useMemo(() => summary?.tests.list ?? [], [summary]);
  const counts = useMemo(() => list.reduce<Partial<Record<TestKind, number>>>((acc, t) => ({ ...acc, [kindOf(t)]: (acc[kindOf(t)] ?? 0) + 1 }), {}), [list]);
  const shown = kind === "all" ? list : list.filter((t) => kindOf(t) === kind);
  const groups = useMemo(() => {
    const byFile = new Map<string, TestEntry[]>();
    for (const t of shown) byFile.set(groupOf(t), [...(byFile.get(groupOf(t)) ?? []), t]);
    return [...byFile.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [shown]);
  const files = useMemo(() => Object.keys(tests?.sources ?? {}).sort(), [tests]);
  const selected = file && tests?.sources[file] !== undefined ? file : files.find((f) => f.includes("e2e")) ?? files[0];
  const openSource = (f: string) => {
    setFile(f);
    sourcesRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const switchLane = (id: LaneId) => { setLane(id); setKind("all"); setFile(null); };

  return (
    <div className="tdd-tests">
      <div className="tdd-lane-switch" role="group" aria-label="Show tests for">
        {lanes.map((id) => {
          const total = subdemo.lanes[id]?.tests.total;
          return (
            <button type="button" key={id} className={`tdd-lane-card tdd-lane-card-${id}`} aria-pressed={lane === id} onClick={() => switchLane(id)}>
              <span className="tdd-lane-card-name">{laneLabels[id]}</span>
              <span className="tdd-lane-card-method">{laneMethods[id]}</span>
              {total !== undefined && <span className="tdd-lane-card-count">{total} tests</span>}
            </button>
          );
        })}
      </div>

      <section className="tdd-tests-section" aria-labelledby="tdd-test-list">
        <h3 id="tdd-test-list">Tests <small className="tdd-muted">{list.length} in {new Set(list.map((t) => t.file)).size} files</small></h3>
        <div className="tdd-kind-filter" role="group" aria-label="Filter by kind">
          <button type="button" aria-pressed={kind === "all"} onClick={() => setKind("all")}>All <b>{list.length}</b></button>
          {kindOrder.filter((k) => counts[k]).map((k) => (
            <button type="button" key={k} aria-pressed={kind === k} onClick={() => setKind(k)} title={testKinds[k].hint}>
              <span className={`tdd-kind tdd-kind-${k}`}>{testKinds[k].label}</span> <b>{counts[k]}</b>
            </button>
          ))}
        </div>
        <p className="tdd-hint">{kind === "all" ? "Grouped by file. Open a file to see its tests, or pick a kind to list only those." : `${testKinds[kind].hint}.`}</p>
        <div className="tdd-test-groups">
          {groups.map(([f, entries]) => {
            const kinds = kindOrder.map((k) => [k, entries.filter((t) => kindOf(t) === k).length] as const).filter(([, n]) => n);
            return (
              <details key={`${kind}-${f}`} className="tdd-test-group" open={kind !== "all" || list.length <= 30}>
                <summary className="tdd-test-group-head">
                  <span className="tdd-test-file">{f === JOURNEYS ? "Agent journeys (tests/journeys/*.md)" : fileLabel(f)}</span>
                  <span className="tdd-test-badges">{kinds.map(([k, n]) => <span key={k} className={`tdd-kind tdd-kind-${k}`} title={testKinds[k].hint}>{testKinds[k].label} {n}</span>)}</span>
                  {tests?.sources[f] !== undefined && <button type="button" className="tdd-link" onClick={(e) => { e.preventDefault(); openSource(f); }}>View source</button>}
                </summary>
                <ul>
                  {entries.map((t, i) => {
                    const k = kindOf(t);
                    const stats = k === "agent-journey" ? summary?.agentJourneys?.find((j) => j.id === t.title) : undefined;
                    return (
                      <li key={`${t.title}-${i}`}>
                        <span className="tdd-test-title">{cleanTitle(t.title)}{stats && <small className="tdd-muted"> · {stats.runs} run{stats.runs === 1 ? "" : "s"}, {formatDuration(stats.totalMs)}</small>}</span>
                        <span className="tdd-test-badges">
                          {stats?.last && <span className={`tdd-kind ${/pass/i.test(stats.last.verdict) ? "tdd-kind-ok" : "tdd-kind-bad"}`} title={stats.last.evidence}>last: {stats.last.verdict}</span>}
                          <span className={`tdd-kind tdd-kind-${k}`} title={testKinds[k].hint}>{testKinds[k].label}</span>
                          {(t.slow || /@slow/.test(t.title)) && <span className="tdd-kind tdd-kind-slow" title="Long-running; outside the fast loop">slow</span>}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </details>
            );
          })}
          {!groups.length && <p className="tdd-hint">No tests of this kind.</p>}
        </div>
      </section>

      {!tests ? error ? <div role="alert"><p>{error}</p><button type="button" className="tdd-link" onClick={() => setRetry((n) => n + 1)}>Retry loading tests</button></div> : <p className="tdd-hint">Loading tests…</p> : (
        <>
          {tests.calibration.length > 0 && <CalibrationList tests={tests} />}

          <section className="tdd-tests-section" aria-labelledby="tdd-test-sources" ref={sourcesRef}>
            <h3 id="tdd-test-sources">Test sources <small className="tdd-muted">{files.length} files</small></h3>
            <div className="tdd-code">
              <ul className="tdd-filelist" aria-label="Test files">
                {files.map((f) => <li key={f}><button type="button" aria-pressed={f === selected} onClick={() => setFile(f)}>{fileLabel(f)}</button></li>)}
              </ul>
              <pre className="tdd-pre tdd-source" tabIndex={0} aria-label={`Source of ${selected}`}>{selected ? tests.sources[selected] : ""}</pre>
            </div>
          </section>

          <section className="tdd-tests-section" aria-labelledby="tdd-test-notes">
            <h3 id="tdd-test-notes">Notes</h3>
            {tests.coverage && <details className="tdd-details"><summary>Coverage note</summary><pre className="tdd-pre">{tests.coverage}</pre></details>}
            {tests.matrix && (
              <details className="tdd-details">
                <summary>Traceability matrix</summary>
                <table className="tdd-table">
                  <thead><tr><th scope="col">Req</th><th scope="col">Tier</th><th scope="col">Justification</th></tr></thead>
                  <tbody>{tests.matrix.requirements.map((r) => <tr key={r.id}><th scope="row">{r.id}</th><td>{r.tier ?? "—"}</td><td>{r.justification ?? r.observable ?? ""}</td></tr>)}</tbody>
                </table>
              </details>
            )}
            {tests.journeys && Object.keys(tests.journeys).length > 0 && (
              <details className="tdd-details">
                <summary>Agent journey prompts ({Object.keys(tests.journeys).length})</summary>
                <p className="tdd-hint">Written checks the building agent carried out itself with one-off Playwright sessions. Time is how long the agent spent on them during phase 2.</p>
                {Object.entries(tests.journeys).map(([id, prompt]) => {
                  const stats = summary?.agentJourneys?.find((j) => j.id === id);
                  return (
                    <details key={id} className="tdd-details">
                      <summary>{id} {stats && <small className="tdd-muted">· {stats.runs} run{stats.runs === 1 ? "" : "s"}, {formatDuration(stats.totalMs)}{stats.last ? ` · last: ${stats.last.verdict}` : ""}</small>}</summary>
                      <pre className="tdd-pre">{prompt}</pre>
                      {stats?.last?.evidence && <p className="tdd-hint">Last evidence: {stats.last.evidence}</p>}
                    </details>
                  );
                })}
              </details>
            )}
            {tests.disputes ? <details className="tdd-details"><summary>Test disputes raised in phase 2</summary><pre className="tdd-pre">{tests.disputes}</pre></details>
              : <p className="tdd-hint">No test disputes were raised in phase 2.</p>}
          </section>
        </>
      )}
    </div>
  );
}

function CalibrationList({ tests }: { tests: LaneTests }) {
  const views = useMemo(() => tests.calibration.map(calibrationView), [tests]);
  const aligned = (rows: { correct: boolean }[]) => (rows.length ? rows.filter((r) => r.correct).length / rows.length : null);
  const all = views.flatMap((v) => v.rows);
  const overall = aligned(all);
  return (
    <section className="tdd-tests-section" aria-labelledby="tdd-calibration">
      <h3 id="tdd-calibration">MD1 calibration <small className="tdd-muted">{views.filter((v) => v.calibrated).length}/{views.length} calibrated{overall !== null ? ` · ${Math.round(overall * 100)}% of ${all.length} fixtures aligned` : ""}</small></h3>
      <p className="tdd-hint">Each MD1 check, quiz and comparison was run on fixtures that should pass and fixtures that should fail (including near misses). Alignment is the share of fixtures MD1 put on the expected side. Open one to see its values against the threshold (the tick).</p>
      <div className="tdd-cal-list">
        {views.map((c) => {
          const a = aligned(c.rows);
          return (
            <details key={c.id} className="tdd-cal-item" data-ok={c.calibrated}>
              <summary>
                <span className="tdd-cal-id">{c.id}</span>
                {c.subtitle && <small className="tdd-muted">{c.subtitle}</small>}
                <span className="tdd-cal-align" data-full={a === 1}>{a === null ? "—" : `${Math.round(a * 100)}%`}<small> aligned{c.rows.length ? ` · ${c.rows.length}` : ""}</small></span>
                <span className={`tdd-kind ${c.calibrated ? "tdd-kind-ok" : "tdd-kind-bad"}`}>{c.calibrated ? "calibrated" : "not calibrated"}</span>
              </summary>
              {c.note && <p className="tdd-hint">{c.note}</p>}
              {c.rows.length > 0 && (
                <ul className="tdd-cal-rows">
                  {c.rows.map((f) => (
                    <li key={f.name} data-correct={f.correct} title={f.why}>
                      <span className="tdd-cal-name">{f.expect === "pass" ? "＋" : "－"} {f.name}</span>
                      <span className="tdd-cal-bar"><i style={{ width: `${Math.max(0, Math.min(1, f.value)) * 100}%` }} data-expect={f.expect} /><b style={{ left: `${Math.max(0, Math.min(1, f.threshold)) * 100}%` }} /></span>
                      <span className="tdd-cal-value">{f.value.toFixed(2)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </details>
          );
        })}
      </div>
    </section>
  );
}
