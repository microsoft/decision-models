"use client";

import { CircleStop, MousePointer2, Play, RotateCcw, Settings2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { z } from "zod";
import { Playground, PlaygroundPanels, PlaygroundPaneHeader } from "@/components/playground/playground";
import { SpecEditor } from "@/components/system-one/spec-editor";
import { Select } from "@/components/ui/select";
import { activate, initialShop, shopHost, shopScenarios, type ShopState } from "@playgrounds/computer_use/frontend/state/demo-shop";
import { legalActions, readShopSnapshot } from "@playgrounds/computer_use/frontend/state/snapshot";
import { defaultComputerSpec, validateComputerSpec } from "@playgrounds/computer_use/frontend/state/spec";
import { specQuestions, type SpecFieldInput } from "@/lib/system-one-spec";
import { primaryModelName } from "@/lib/model-branding";
import { DemoShop } from "./demo-shop";
import "./computer-use-playground.css";

const choiceSchema = z.object({ choice: z.string(), selected_probability: z.number() }).passthrough();
const decisionSchema = z.object({
  status: z.enum(["execute", "escalate", "done"]),
  action: z.string(),
  target_id: z.string().nullable(),
  confidence: z.number().nullable(),
  rationale: z.string().nullable(),
  answers: z.object({
    action: choiceSchema.optional(),
    target: choiceSchema.optional(),
    satisfied: z.object({ yes_probability: z.number() }).passthrough().optional(),
  }).passthrough(),
  pi_elapsed_ms: z.number().optional(),
}).passthrough();
type Decision = z.infer<typeof decisionSchema>;

type Trace = { step: number; url: string; targetName: string | null; decision: Decision };
type RunStatus = "ready" | "running" | "done" | "escalated" | "stopped" | "limit" | "error";
const statusLabels: Record<RunStatus, string> = {
  ready: "Ready", running: "Running", done: "Done", escalated: "Escalated",
  stopped: "Stopped", limit: "Step limit", error: "Error",
};

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const percent = (value: number | undefined | null) => value == null ? "—" : `${Math.round(value * 100)}%`;

export function ComputerUseLab({ stepDelayMs = 600 }: { stepDelayMs?: number }) {
  const [scenarioId, setScenarioId] = useState(shopScenarios[0].id);
  const scenario = shopScenarios.find(item => item.id === scenarioId)!;
  const [task, setTask] = useState(scenario.task);
  const [maxSteps, setMaxSteps] = useState(12);
  const [shop, setShop] = useState<ShopState>(() => initialShop(scenario.startPath));
  const [canGoBack, setCanGoBack] = useState(false);
  const [traces, setTraces] = useState<Trace[]>([]);
  const [highlight, setHighlight] = useState<string | null>(null);
  const [status, setStatus] = useState<RunStatus>("ready");
  const [error, setError] = useState<string | null>(null);
  const [spec, setSpec] = useState<SpecFieldInput[]>(defaultComputerSpec);
  const [specValid, setSpecValid] = useState(true);
  const run = useRef<AbortController | null>(null);
  const shopRef = useRef(shop);
  const history = useRef<string[]>([]);
  const viewer = useRef<HTMLDivElement>(null);
  const running = status === "running";
  const stepLimitValid = Number.isInteger(maxSteps) && maxSteps >= 1 && maxSteps <= 20;

  useEffect(() => () => run.current?.abort(), []);
  useEffect(() => {
    if (highlight) viewer.current?.querySelector(`[data-target="${highlight}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [highlight]);

  // flushSync commits each change so the next snapshot reads the page the agent just produced.
  function show(next: ShopState) {
    shopRef.current = next;
    flushSync(() => { setShop(next); setCanGoBack(history.current.length > 0); });
  }

  function apply(next: ShopState) {
    if (next.path !== shopRef.current.path) history.current = [...history.current, shopRef.current.path];
    show(next);
  }

  function back() {
    const previous = history.current.at(-1);
    if (previous === undefined) return;
    history.current = history.current.slice(0, -1);
    show({ ...shopRef.current, path: previous, notice: "" });
  }

  function reset(id = scenarioId) {
    run.current?.abort();
    history.current = [];
    show(initialShop(shopScenarios.find(item => item.id === id)!.startPath));
    setTraces([]);
    setHighlight(null);
    setError(null);
    setStatus("ready");
  }

  async function decide(signal: AbortSignal, recent: { action: string; target: string | null; outcome: string }[]) {
    const snapshot = readShopSnapshot(viewer.current!, shopRef.current.path, history.current.length > 0);
    const response = await fetch("/api/backend/computer/decide", {
      method: "POST", headers: { "Content-Type": "application/json" }, signal,
      body: JSON.stringify({
        provider: "pi", task, page: snapshot.page, elements: snapshot.elements, page_text: snapshot.page_text,
        recent_actions: recent.slice(-8), legal_actions: legalActions(snapshot), questions: specQuestions(spec),
      }),
    });
    const data: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const detail = (data as { detail?: unknown } | null)?.detail;
      throw new Error(typeof detail === "string" ? detail : `${primaryModelName} could not choose a browser action.`);
    }
    return { snapshot, decision: decisionSchema.parse(data) };
  }

  async function runAgent() {
    reset();
    const controller = new AbortController();
    run.current = controller;
    setStatus("running");
    const recent: { action: string; target: string | null; outcome: string }[] = [];
    try {
      for (let step = 1; step <= maxSteps; step++) {
        const url = `https://${shopHost}${shopRef.current.path}`;
        const { snapshot, decision } = await decide(controller.signal, recent);
        if (controller.signal.aborted) return;
        const target = decision.target_id ? snapshot.targets.get(decision.target_id) ?? null : null;
        const targetName = snapshot.elements.find(element => element.id === decision.target_id)?.name ?? null;
        setTraces(current => [...current, { step, url, targetName, decision }]);
        if (decision.status === "done") return setStatus("done");
        if (decision.status === "escalate") return setStatus("escalated");
        if (decision.action === "click" && target) {
          setHighlight(target);
          await wait(stepDelayMs);
          if (controller.signal.aborted) return;
          apply(activate(shopRef.current, target));
          setHighlight(null);
        } else if (decision.action === "go_back") {
          back();
        } else {
          throw new Error(`${primaryModelName} chose an action the simulated browser cannot perform.`);
        }
        recent.push({ action: decision.action, target: decision.target_id, outcome: "executed" });
      }
      setStatus("limit");
    } catch (failure) {
      if (controller.signal.aborted) return;
      setHighlight(null);
      setError(failure instanceof Error ? failure.message : "The browser agent failed.");
      setStatus("error");
    } finally {
      if (run.current === controller) run.current = null;
    }
  }

  function stop() {
    run.current?.abort();
    setHighlight(null);
    setStatus("stopped");
  }

  const piMs = traces.reduce((sum, trace) => sum + (trace.decision.pi_elapsed_ms ?? 0), 0);
  return (
    <Playground className="computer-playground" label="Computer-use playground" title="Computer use" subtitle="Browser agent playground"
      status={(
        <><span><span className="status-dot" />{running ? "Browser agent running" : "Browser workspace"}</span><span>{spec.length} questions<span className="playground-status-divider">/</span>Simulated browser<span className="playground-status-divider">/</span>{primaryModelName} decisions</span></>
      )}
    >
      <PlaygroundPanels rightLabel="browser task configuration" left={(
        <SpecEditor value={spec} defaults={defaultComputerSpec} onChange={setSpec} disabled={running}
          onValidityChange={setSpecValid} validate={validateComputerSpec}
          locks={{ action: { type: "choice", options: true }, target: { type: "choice", options: true, descriptions: true }, satisfied: { type: "noul" } }}
          note="Action options are filtered to legal actions; target options are bound to the current page's controls at each step. Extra questions appear in the trace, not execution policy. Completion and safety gates remain code-owned."
        />
      )} center={(
        <section className="playground-pane computer-comparison-pane" aria-labelledby="computer-comparison-title">
          <PlaygroundPaneHeader id="computer-comparison-title" title="MD1 browser agent" icon={<MousePointer2 size={15} />}
            status={<span className={`playground-run-status ${running ? "running" : ""}`}><i aria-hidden="true" />{statusLabels[status]}</span>}
            actions={<>
              <button className="playground-run" onClick={() => void runAgent()} disabled={running || !specValid || !stepLimitValid || !task.trim()}><Play size={14} fill="currentColor" /> Run</button>
              <button className="playground-secondary playground-stop" onClick={stop} disabled={!running}><CircleStop size={14} /> Stop</button>
              <button className="playground-secondary" onClick={() => reset()} disabled={running}><RotateCcw size={14} /> Reset</button>
            </>}
          />
          <div className="playground-scroll">
            <section className="computer-grid"><article className="computer-lane">
              <div className="lane-metrics">
                <span><small>Steps</small><b>{traces.length} / {maxSteps}</b></span>
                <span><small>Pi call time</small><b>{piMs ? `${Math.round(piMs / 100) / 10}s` : "—"}</b></span>
                <span><small>Status</small><b>{statusLabels[status]}</b></span>
              </div>
              <div className="computer-viewer" ref={viewer}>
                <DemoShop state={shop} highlight={highlight} interactive={!running}
                  canGoBack={canGoBack} onBack={back}
                  onActivate={target => apply(activate(shopRef.current, target))} />
              </div>
              {error && <p className="lane-error" role="alert">{error}</p>}
              <div className="computer-trace">
                <h2>Decision trace</h2>
                {traces.length
                  ? [...traces].reverse().map(({ step, url, targetName, decision }) => (
                    <details key={step}>
                      <summary><span>#{step} <strong>{decision.action}</strong>{targetName ? ` · ${targetName}` : ""}</span><span>{percent(decision.confidence)}</span></summary>
                      <div>
                        <p>{decision.rationale || "Structured action returned without a rationale."}</p>
                        <p>
                          Action probability: {percent(decision.answers.action?.selected_probability)}
                          {decision.answers.target && <> · Target probability: {percent(decision.answers.target.selected_probability)}</>}
                          {" · "}Completion probability: {percent(decision.answers.satisfied?.yes_probability)}
                        </p>
                        <code>{url} · {decision.status} · {decision.pi_elapsed_ms === undefined ? "No Pi timing" : `${Math.round(decision.pi_elapsed_ms)}ms Pi call`}</code>
                      </div>
                    </details>
                  ))
                  : <p className="trace-empty">Press Run to let {primaryModelName} operate the Demo Shop.</p>}
              </div>
            </article></section>
          </div>
        </section>
      )} right={(
        <section className="playground-pane playground-configuration" aria-labelledby="computer-task-title">
          <PlaygroundPaneHeader id="computer-task-title" title="Task" icon={<Settings2 size={15} />}
            actions={<div className="playground-selector"><span>Sample</span><Select label="Sample" value={scenarioId}
              options={shopScenarios.map(item => ({ value: item.id, label: item.name }))}
              disabled={running}
              onChange={value => {
                const next = shopScenarios.find(item => item.id === value)!;
                setScenarioId(value);
                setTask(next.task);
                reset(value);
              }} /></div>} />
          <div className="playground-scroll">
            <div className="computer-task-config">
              <label htmlFor="computer-task-prompt">Task prompt</label>
              <textarea id="computer-task-prompt" value={task} disabled={running} maxLength={4000} onChange={event => setTask(event.target.value)} />
              <label htmlFor="computer-step-limit">Step limit</label>
              <input id="computer-step-limit" type="number" min={1} max={20} value={Number.isFinite(maxSteps) ? maxSteps : ""} disabled={running} onChange={event => setMaxSteps(event.target.valueAsNumber)} />
              {!stepLimitValid && <p className="lane-error" role="alert">Choose a step limit from 1 to 20.</p>}
              <div className="computer-config-note"><strong>Simulated browser</strong><p>The Demo Shop runs in your browser. At each step, {primaryModelName} reads the page&apos;s controls and text, then picks the target, the action and whether the task is done; the playground performs that action here. Each step makes a billable Foundry call.</p></div>
              <div className="computer-config-note"><strong>Take over manually</strong><p>Click the Demo Shop yourself when the agent is idle. Run and Reset restore the sample&apos;s starting page.</p></div>
              <div className="computer-config-note"><strong>Private demo shop</strong><p>No login, payment details, or real purchases. Orders exist only on this page and reset when you leave.</p></div>
            </div>
          </div>
        </section>
      )} />
    </Playground>
  );
}
