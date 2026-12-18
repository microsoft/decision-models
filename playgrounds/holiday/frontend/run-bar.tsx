"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, Check, Cog, LoaderCircle, Play, RotateCw, Sparkles } from "lucide-react";
import type { RunStatus } from "./client";
import { getHolidayDemo } from "./demos";

export function formatLatency(ms: number) {
  return ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(2)} s`;
}

function useElapsed(status: RunStatus) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (status.state !== "running") return;
    const timer = setInterval(() => setNow(performance.now()), 50);
    return () => clearInterval(timer);
  }, [status]);
  return status.state === "running" ? Math.max(0, now - status.startedAt) : 0;
}

/**
 * Fixed bottom bar with the Ask MD1 button. Once asked, it animates the pipeline in place:
 * MD1 answers the question (shimmering, with live latency), then code makes the plan.
 * `onRun(all)` re-asks every question when `all` is true.
 */
export function RunBar({ slug, missing, total, status, onRun, unit = "answers" }: {
  slug: string; missing: number; total: number; status: RunStatus; onRun: (all: boolean) => void; unit?: string;
}) {
  const demo = getHolidayDemo(slug);
  const elapsed = useElapsed(status);
  const [runs, setRuns] = useState(0);
  const running = status.state === "running";
  const failed = status.state === "error";
  const last = status.state === "idle" ? status.last : undefined;
  const again = missing === 0 && total > 0;
  const shown = running || failed || !!last;
  // Rendered at the page root: animated ancestors (demo switch) would otherwise re-anchor this fixed bar.
  const [root, setRoot] = useState<HTMLElement | null>(null);
  useEffect(() => setRoot(document.querySelector<HTMLElement>(".holiday-page")), []);
  const bar = (
    <div className="holiday-askbar" role="region" aria-label="Ask MD1" data-phase={running ? "asking" : failed ? "error" : last ? "done" : "idle"}>
      <div className="holiday-askbar-inner page-shell">
        {shown && demo ? (
          <ol className="holiday-steps" key={runs} aria-live="polite">
            <li className="holiday-step holiday-step-md1" data-state={running ? "active" : failed ? "failed" : "complete"}
              style={{ ["--progress" as string]: running ? status.done / Math.max(1, status.count) : 1 }}>
              <span className="holiday-step-tag">{running ? <LoaderCircle size={13} className="holiday-spin" aria-hidden="true" /> : <Sparkles size={13} aria-hidden="true" />} MD1</span>
              <span className={running ? "holiday-step-text holiday-step-question" : "holiday-step-text"} title={failed ? status.message : undefined}>
                {failed ? status.message : `“${demo.md1}”`}
              </span>
              <span className="holiday-step-meta">
                {running ? <><b>{status.done}/{status.count}</b> {unit} · {formatLatency(elapsed)}</>
                  : last ? <><b>{last.count}/{last.count}</b> {unit} in <b>{formatLatency(last.ms)}</b></> : null}
              </span>
            </li>
            <li className="holiday-step-arrow" aria-hidden="true"><ArrowRight size={16} /></li>
            <li className="holiday-step holiday-step-code" data-state={running || failed ? "waiting" : "complete"}>
              <span className="holiday-step-tag"><Cog size={13} aria-hidden="true" /> Code</span>
              <span className="holiday-step-text">{demo.code}</span>
              {!running && !failed && <span className="holiday-step-meta"><Check size={12} aria-hidden="true" /> instant</span>}
            </li>
          </ol>
        ) : (
          <span className="holiday-askbar-hint">{missing ? `${missing} ${unit} to ask` : `${total} ${unit} answered`}</span>
        )}
        <button type="button" className={again ? "playground-secondary holiday-ask" : "playground-run holiday-ask"}
          onClick={() => { setRuns(count => count + 1); onRun(again); }} disabled={running || total === 0}>
          {running ? <LoaderCircle size={15} className="holiday-spin" aria-hidden="true" />
            : again ? <RotateCw size={14} aria-hidden="true" /> : <Play size={14} fill="currentColor" aria-hidden="true" />}
          {running ? "Asking MD1…" : again ? "Ask MD1 again" : `Ask MD1 (${missing}${total - missing ? " new" : ""})`}
        </button>
      </div>
    </div>
  );
  return root ? createPortal(bar, root) : bar;
}
