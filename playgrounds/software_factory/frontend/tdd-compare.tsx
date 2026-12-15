"use client";

import Link from "next/link";
import { ArrowLeft, Columns2, PanelLeft } from "lucide-react";
import { useState } from "react";
import type { LaneId, SubdemoData, Verdict } from "./types";
import { laneLabels, requirementIds } from "./data";
import { AppFrame, ViewportToggle, type Viewport } from "./app-frame";
import { HillClimbPanel } from "./hill-climb";
import { IterationTimeline } from "./iteration-timeline";
import { Scorecard } from "./scorecard";
import { TestsPanel } from "./tests-panel";

const tabs = ["Spec", "Hill climbing", "Tests", "Screenshots", "Timeline", "Judge"] as const;
type Tab = (typeof tabs)[number];
const lanes: LaneId[] = ["baseline", "md1"];

export function TddCompare({ subdemo }: { subdemo: SubdemoData }) {
  const [viewport, setViewport] = useState<Viewport>("desktop");
  const [focus, setFocus] = useState<LaneId | null>(null);
  const [tab, setTab] = useState<Tab>("Spec");
  const shown = focus ? [focus] : lanes.filter((id) => subdemo.lanes[id]);
  return (
    <div className="tdd-page page-shell">
      <nav className="tdd-breadcrumb"><Link href="/demos/software-factory"><ArrowLeft size={14} aria-hidden="true" /> Software Factory</Link></nav>
      <header className="tdd-compare-header">
        <div>
          <span className="tdd-kicker">{subdemo.kind}</span>
          <h1>{subdemo.title}</h1>
          <p>{subdemo.tagline} Same plan, two lanes: TDD without MD1 (code tests plus agent checks the building agent carries out itself) and TDD with MD1 (code tests plus calibrated MD1 checks). Each lane wrote its tests first, then a fresh session built the app against the frozen tests.</p>
        </div>
      </header>

      <section aria-labelledby="apps-title" className="tdd-apps">
        <div className="tdd-section-bar">
          <h2 id="apps-title">Try both apps</h2>
          <div className="tdd-toolbar">
            <ViewportToggle value={viewport} onChange={setViewport} />
            <div className="tdd-segmented" role="group" aria-label="Layout">
              <button type="button" aria-pressed={!focus} onClick={() => setFocus(null)}><Columns2 size={13} aria-hidden="true" /> Side by side</button>
              {lanes.map((id) => <button type="button" key={id} aria-pressed={focus === id} onClick={() => setFocus(id)}><PanelLeft size={13} aria-hidden="true" /> {laneLabels[id]}</button>)}
            </div>
          </div>
        </div>
        <p className="tdd-hint">Click inside an app to give it keyboard focus. Apps run in a sandbox with no network access.</p>
        <div className="tdd-frames" data-count={shown.length}>
          {shown.map((id) => subdemo.lanes[id] && <AppFrame key={id} src={subdemo.lanes[id]!.appUrl} title={`${subdemo.title}, ${laneLabels[id]}`} label={laneLabels[id]} viewport={viewport} />)}
        </div>
      </section>

      <section aria-labelledby="score-title">
        <h2 id="score-title" className="tdd-section-title">Scorecard</h2>
        <Scorecard subdemo={subdemo} />
        <ul className="tdd-notes-list">
          <li>One run per lane so far. Treat differences as signals, not conclusions.</li>
          {subdemo.notes.map((note) => <li key={note}>{note}</li>)}
        </ul>
      </section>

      <section className="tdd-tabs">
        <div role="tablist" aria-label="Details" className="tdd-tablist">
          {tabs.map((t) => <button key={t} role="tab" id={`tab-${t}`} aria-selected={tab === t} aria-controls={`panel-${t}`} onClick={() => setTab(t)}>{t}</button>)}
        </div>
        <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="tdd-tabpanel">
          {tab === "Spec" && <RequirementsPanel subdemo={subdemo} />}
          {tab === "Hill climbing" && <HillClimbPanel subdemo={subdemo} />}
          {tab === "Tests" && <TestsPanel subdemo={subdemo} />}
          {tab === "Screenshots" && <ScreenshotsPanel subdemo={subdemo} />}
          {tab === "Timeline" && <IterationTimeline lanes={subdemo.lanes} />}
          {tab === "Judge" && <JudgePanel subdemo={subdemo} />}
        </div>
      </section>
    </div>
  );
}

function RequirementsPanel({ subdemo }: { subdemo: SubdemoData }) {
  if (subdemo.specKind === "plan") return <PlanPanel subdemo={subdemo} />;
  const requirements = requirementIds(subdemo.requirements);
  const coverage = (id: LaneId, req: string) => subdemo.lanes[id]?.coverage.find((c) => c.id === req);
  return (
    <div className="tdd-requirements">
      <p className="tdd-hint">Which requirements each lane&apos;s own tests covered, and at which tier. Rows that code alone could not test are where the lanes differ: agent checks without MD1, calibrated MD1 checks with it.</p>
      <table className="tdd-table">
        <thead><tr><th scope="col">Requirement</th>{lanes.map((id) => <th scope="col" key={id}>{laneLabels[id]}</th>)}</tr></thead>
        <tbody>
          {requirements.map((r) => (
            <tr key={r.id}>
              <th scope="row"><b>{r.id}</b> {r.text}</th>
              {lanes.map((id) => {
                const c = coverage(id, r.id);
                return <td key={id}>{c ? <><span className="tdd-tier">{c.tier ?? "—"}</span> {c.tests} test{c.tests === 1 ? "" : "s"}</> : <span className="tdd-muted">untested</span>}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <AcceptanceDetails subdemo={subdemo} />
      <details className="tdd-details">
        <summary>Original requirements prompt</summary>
        <pre className="tdd-pre">{subdemo.requirements}</pre>
      </details>
    </div>
  );
}

function PlanPanel({ subdemo }: { subdemo: SubdemoData }) {
  return (
    <div className="tdd-requirements">
      <p className="tdd-hint">Both lanes received this plan as free-form text and wrote one suite for the whole plan, with no per-requirement mapping. Each lane&apos;s coverage note is under Tests.</p>
      <pre className="tdd-pre">{subdemo.requirements}</pre>
      <AcceptanceDetails subdemo={subdemo} />
    </div>
  );
}

function AcceptanceDetails({ subdemo }: { subdemo: SubdemoData }) {
  return (
    <details className="tdd-details">
      <summary>Hidden acceptance results</summary>
      <div className="tdd-two">
        {lanes.map((id) => (
          <div key={id}>
            <h3>{laneLabels[id]}</h3>
            <ul className="tdd-results">
              {subdemo.lanes[id]?.acceptance?.results.map((r) => <li key={r.title} data-status={r.status}><span>{r.status === "passed" ? "✓" : "✗"}</span> {r.title}{r.error && <small>{r.error}</small>}</li>)}
            </ul>
          </div>
        ))}
      </div>
    </details>
  );
}

function ScreenshotsPanel({ subdemo }: { subdemo: SubdemoData }) {
  const names = [...new Set(lanes.flatMap((id) => subdemo.lanes[id]?.shots.map((s) => s.name) ?? []))];
  return (
    <div className="tdd-shots">
      <p className="tdd-hint">Captured with Playwright through each app&apos;s testability hooks, in identical states.</p>
      {names.map((name) => {
        const label = lanes.map((id) => subdemo.lanes[id]?.shots.find((s) => s.name === name)?.label).find(Boolean);
        return (
          <figure key={name} className="tdd-shot-row">
            <figcaption>{label}</figcaption>
            <div className="tdd-two">
              {lanes.map((id) => {
                const shot = subdemo.lanes[id]?.shots.find((s) => s.name === name);
                // eslint-disable-next-line @next/next/no-img-element
                return <div key={id}><span className="tdd-frame-label">{laneLabels[id]}</span>{shot ? <a href={shot.src} target="_blank" rel="noopener noreferrer"><img src={shot.src} alt={`${laneLabels[id]}: ${shot.label}`} loading="lazy" /></a> : <p className="tdd-muted">Not captured</p>}</div>;
              })}
            </div>
          </figure>
        );
      })}
    </div>
  );
}

const verdictMark = (v: number) => (v >= 0.99 ? "pass" : v <= 0.01 ? "fail" : "partial");

function JudgePanel({ subdemo }: { subdemo: SubdemoData }) {
  const judge = subdemo.judge;
  if (!judge) return <p className="tdd-hint">The blind judge has not run for this sub-demo yet.</p>;
  return (
    <div className="tdd-judge">
      <p className="tdd-hint">{judge.judge} reviewed both apps blind as A and B, then again with the order swapped. Item scores average both passes. A preference that flips with the order counts as a tie.</p>
      <div className="tdd-prefs">
        {(Object.entries(judge.preference) as [string, { values: number[]; mean: number; consistent: boolean }][]).map(([k, p]) => (
          <div key={k} className="tdd-pref">
            <span>{k.replaceAll("_", " ")}</span>
            <span className="tdd-pref-scale" aria-label={`${p.mean > 0 ? "favors TDD with MD1" : p.mean < 0 ? "favors TDD without MD1" : "tie"} (${p.mean.toFixed(1)})`}><i style={{ left: `${((p.mean + 2) / 4) * 100}%` }} /></span>
            <small>{p.consistent ? `${p.mean > 0 ? "With MD1" : p.mean < 0 ? "Without MD1" : "Tie"} ${Math.abs(p.mean).toFixed(1)}` : "Inconsistent → tie"}</small>
          </div>
        ))}
        <div className="tdd-pref-axis"><span>← Without MD1 better</span><span>With MD1 better →</span></div>
      </div>
      <table className="tdd-table">
        <thead><tr><th scope="col">Checklist item</th>{lanes.map((id) => <th scope="col" key={id}>{laneLabels[id]}</th>)}<th scope="col">Evidence</th></tr></thead>
        <tbody>
          {judge.items.map((item) => {
            const check = subdemo.checklist.find((c) => c.id === item.id);
            return (
              <tr key={item.id}>
                <th scope="row"><b>{item.id}</b> {check?.check}</th>
                {lanes.map((id) => <td key={id}><span className={`tdd-verdict tdd-verdict-${verdictMark(item[id])}`}>{verdictMark(item[id]) as Verdict}</span>{!item.consistent && <small className="tdd-muted"> varies</small>}</td>)}
                <td className="tdd-evidence">
                  {item.evidence[0] && <><small className="tdd-muted">A = {laneLabels[item.evidence[0].A]}, B = {laneLabels[item.evidence[0].B]}</small><br />{item.evidence[0].text}</>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {judge.runs.map((run) => <details key={run.order} className="tdd-details"><summary>Judge rationale ({run.order}: A = {laneLabels[run.labels.A]}, B = {laneLabels[run.labels.B]})</summary><p>{run.rationale}</p>{lanes.map((id) => <p key={id}><b>{laneLabels[id]}:</b> {run.summary[id]}</p>)}</details>)}
    </div>
  );
}
