"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  CheckCircle2,
  CircleGauge,
  Database,
  FileCode2,
  FileJson2,
  ListChecks,
  LoaderCircle,
  Mail,
  Play,
  RotateCcw,
  Scale,
  ShieldAlert,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Playground,
  PlaygroundPaneHeader,
  PlaygroundPanels,
} from "@/components/playground/playground";
import { SpecEditor, type SpecFieldLock } from "@/components/system-one/spec-editor";
import { StateViewer } from "./state-viewer";
import { BackendError, request, streamRequest } from "@/lib/backend";
import {
  decisionLabProfileSchema,
  decisionBatchEventSchema,
  decisionLabResultSchema,
  decisionLabSpecFields,
  decisionLabSpecQuestions,
  validateDecisionLabSpec,
  type DecisionLabId,
  type DecisionLabProfile,
  type DecisionLabResult,
} from "@/lib/decision-labs";
import { providerDisplayName } from "@/lib/model-branding";
import {
  computerUseEstimateRates,
  estimateUsageCostUsd,
  formatEstimatedCost,
  sumEstimatedCosts,
} from "@playgrounds/computer_use/frontend/state/cost";
import type { SpecFieldInput } from "@/lib/system-one-spec";
import "./decision-lab.css";

type LaneKey = "left" | "right";
type LaneState = {
  status: "idle" | "running" | "complete" | "error";
  result?: DecisionLabResult;
  batch?: ReviewUnitResult[];
  elapsedMs?: number;
  callCount?: number;
  estimatedCostUsd?: number | null;
  error?: string;
};
type EvaluationUnit = {
  id: string;
  filename: string;
  section: string;
  state: Record<string, unknown>;
};
type ReviewUnitResult = EvaluationUnit & {
  result?: DecisionLabResult;
  error?: string;
};
type LaneMetrics = {
  calls: number;
  elapsedMs: number | null;
  estimatedCostUsd: number | null;
  complete: boolean;
};
type OnboardingOption = { id: string; label: string };
type OnboardingQuestion = {
  id: string;
  question: string;
  options: OnboardingOption[];
};
type OnboardingTotals = {
  calls: number;
  elapsedMs: number | undefined;
  estimatedCostUsd: number | null;
};

const emptyLane = (): LaneState => ({ status: "idle" });
const emptyOnboardingTotals = (): OnboardingTotals => ({
  calls: 0,
  elapsedMs: 0,
  estimatedCostUsd: 0,
});
const formatPercent = (value: number) => `${Math.round(value * 100)}%`;
const formatTime = (value?: number) => value === undefined
  ? "—"
  : value < 1000 ? `${Math.round(value)} ms` : `${(value / 1000).toFixed(2)} s`;

export function DecisionLab({ id }: { id: DecisionLabId }) {
  const [profile, setProfile] = useState<DecisionLabProfile | null>(null);
  const [exampleIndex, setExampleIndex] = useState(0);
  const [stateText, setStateText] = useState("");
  const [spec, setSpec] = useState<SpecFieldInput[]>([]);
  const [defaultSpec, setDefaultSpec] = useState<SpecFieldInput[]>([]);
  const [specValid, setSpecValid] = useState(false);
  const [lanes, setLanes] = useState<Record<LaneKey, LaneState>>({
    left: emptyLane(),
    right: emptyLane(),
  });
  const [loadError, setLoadError] = useState("");
  const [onboardingQuestionIds, setOnboardingQuestionIds] = useState<
    Record<LaneKey, string | null>
  >({ left: null, right: null });
  const [onboardingStates, setOnboardingStates] = useState<
    Record<LaneKey, Record<string, unknown> | null>
  >({ left: null, right: null });
  const abortRef = useRef<AbortController | null>(null);
  const onboardingStateRefs = useRef<
    Record<LaneKey, Record<string, unknown> | null>
  >({ left: null, right: null });
  const onboardingTotalsRef = useRef<Record<LaneKey, OnboardingTotals>>({
    left: emptyOnboardingTotals(),
    right: emptyOnboardingTotals(),
  });
  const onboardingRunningRef = useRef<Record<LaneKey, boolean>>({
    left: false,
    right: false,
  });
  const onboardingPendingRef = useRef<Record<LaneKey, boolean>>({
    left: false,
    right: false,
  });
  const onboardingAbortRefs = useRef<Record<LaneKey, AbortController | null>>({
    left: null,
    right: null,
  });
  const running = lanes.left.status === "running" || lanes.right.status === "running";
  const metrics = {
    left: laneMetricValues(lanes.left),
    right: laneMetricValues(lanes.right),
  };

  useEffect(() => {
    const abort = new AbortController();
    void (async () => {
      try {
        const loaded = decisionLabProfileSchema.parse(
          await request(`${id}/profile`, { signal: abort.signal }),
        );
        const fields = decisionLabSpecFields(loaded);
        setProfile(loaded);
        setSpec(fields);
        setDefaultSpec(fields);
        setSpecValid(true);
        const initialState = loaded.examples[0]?.state ?? {};
        setStateText(JSON.stringify(initialState, null, 2));
        if (id === "product-onboarding") {
          onboardingStateRefs.current = { left: initialState, right: initialState };
          setOnboardingStates({ left: initialState, right: initialState });
          const firstQuestion = onboardingForm(initialState)[0]?.id ?? null;
          setOnboardingQuestionIds({ left: firstQuestion, right: firstQuestion });
        }
      } catch (error) {
        if (!abort.signal.aborted) {
          setLoadError(error instanceof Error ? error.message : "Could not load this demo.");
        }
      }
    })();
    return () => abort.abort();
  }, [id]);

  useEffect(() => () => {
    abortRef.current?.abort();
    onboardingAbortRefs.current.left?.abort();
    onboardingAbortRefs.current.right?.abort();
  }, []);

  const parsedState = useMemo(() => {
    try {
      const value: unknown = JSON.parse(stateText);
      return value && typeof value === "object" && !Array.isArray(value)
        ? value as Record<string, unknown>
        : null;
    } catch {
      return null;
    }
  }, [stateText]);

  const locks = useMemo(() => Object.fromEntries(defaultSpec.map(field => [
    field.id,
    { type: field.type ?? "choice", options: true } satisfies SpecFieldLock,
  ])), [defaultSpec]);
  const evaluationUnits = useMemo(
    () => parsedState ? statesForEvaluation(id, parsedState) : [],
    [id, parsedState],
  );

  function invalidateResults() {
    abortRef.current?.abort();
    onboardingAbortRefs.current.left?.abort();
    onboardingAbortRefs.current.right?.abort();
    onboardingRunningRef.current = { left: false, right: false };
    onboardingPendingRef.current = { left: false, right: false };
    onboardingTotalsRef.current = {
      left: emptyOnboardingTotals(),
      right: emptyOnboardingTotals(),
    };
    setLanes({ left: emptyLane(), right: emptyLane() });
  }

  function selectCorpusItem(index: number) {
    if (!profile || running) return;
    setExampleIndex(index);
    setStateText(JSON.stringify(profile.examples[index].state, null, 2));
    invalidateResults();
  }

  async function runLane(
    laneKey: LaneKey,
    units: EvaluationUnit[],
    questions: ReturnType<typeof decisionLabSpecQuestions>,
    signal: AbortSignal,
  ): Promise<LaneState | null> {
    setLanes(previous => ({ ...previous, [laneKey]: { status: "running" } }));
    try {
      const batch: ReviewUnitResult[] = units.map(unit => ({ ...unit }));
      const update = () => setLanes(previous => ({
        ...previous,
        [laneKey]: {
          status: "running", batch: [...batch], elapsedMs: averagePiLatency(batch),
          callCount: batch.filter(item => item.result || item.error).length,
        },
      }));
      if (units.length === 1) {
        batch[0].result = await evaluateUnit(id, units[0].state, questions, signal);
      } else {
        const chunks: { id: string; state: Record<string, unknown>; index: number }[][] = [];
        for (let offset = 0; offset < units.length; offset += 16) {
          chunks.push(units.slice(offset, offset + 16).map((unit, index) => ({
            id: crypto.randomUUID(), state: unit.state, index: offset + index,
          })));
        }
        let cursor = 0;
        const worker = async () => {
          while (cursor < chunks.length) {
            const chunk = chunks[cursor++];
            const seen = new Set<string>();
            try {
              await streamRequest(`${id}/batch`, {
                execution_id: crypto.randomUUID(),
                items: chunk.map(item => ({ id: item.id, state: item.state })), questions,
              }, raw => {
                const event = decisionBatchEventSchema.parse(raw);
                if (event.type === "error") throw new BackendError(event.detail, 409);
                if (event.type === "done" && seen.size !== chunk.length) {
                  throw new BackendError("The backend omitted admitted batch items.", 502);
                }
                if (event.type !== "result" || seen.has(event.id)) return;
                const item = chunk.find(candidate => candidate.id === event.id);
                if (!item) throw new BackendError("The backend returned an unknown batch item.", 502);
                seen.add(event.id);
                batch[item.index] = {
                  ...units[item.index],
                  ...(event.result ? { result: event.result } : { error: event.error }),
                };
                if (!signal.aborted) update();
              }, signal);
            } catch (error) {
              if (signal.aborted) throw error;
              for (const item of chunk) {
                if (!seen.has(item.id)) batch[item.index].error = error instanceof Error
                  ? error.message : "The batch could not complete.";
              }
              update();
            }
          }
        };
        await Promise.all(Array.from({ length: Math.min(2, chunks.length) }, worker));
      }
      if (signal.aborted) return null;
      const failures = batch.filter(item => item.error).length;
      if (units.length === 1 && failures) throw new Error(batch[0].error);
      const nextLane: LaneState = {
        status: failures ? "error" : "complete",
        ...(units.length === 1 ? { result: batch[0].result } : { batch }),
        ...(failures ? { error: `${failures} of ${units.length} review units failed.` } : {}),
        elapsedMs: averagePiLatency(batch),
      };
      setLanes(previous => ({ ...previous, [laneKey]: nextLane }));
      return nextLane;
    } catch (error) {
      if (!signal.aborted) {
        const nextLane: LaneState = {
          status: "error",
          error: error instanceof Error ? error.message : "The provider could not decide.",
        };
        setLanes(previous => ({ ...previous, [laneKey]: nextLane }));
        return nextLane;
      }
      return null;
    }
  }

  async function evaluateState(state: Record<string, unknown>) {
    const units = statesForEvaluation(id, state);
    if (!specValid || running || units.length === 0) return null;
    const abort = new AbortController();
    abortRef.current = abort;
    const questions = decisionLabSpecQuestions(spec);
    return runLane("left", units, questions, abort.signal);
  }

  async function evaluate() {
    if (!parsedState) return;
    if (id === "product-onboarding") {
      for (const laneKey of ["left"] as const) {
        const state = onboardingStateRefs.current[laneKey] ?? parsedState;
        void runOnboardingLane(laneKey, state);
      }
      return;
    }
    await evaluateState(parsedState);
  }

  function answerOnboarding(laneKey: LaneKey, questionId: string, optionId: string) {
    const currentState = onboardingStateRefs.current[laneKey] ?? parsedState;
    if (!currentState) return;
    const nextState = {
      ...currentState,
      answers: { ...onboardingAnswers(currentState), [questionId]: optionId },
    };
    onboardingStateRefs.current[laneKey] = nextState;
    setOnboardingStates(previous => ({ ...previous, [laneKey]: nextState }));
    if (onboardingRunningRef.current[laneKey]) {
      onboardingPendingRef.current[laneKey] = true;
    } else {
      void runOnboardingLane(laneKey, nextState);
    }
  }

  async function runOnboardingLane(
    laneKey: LaneKey,
    state: Record<string, unknown>,
  ): Promise<void> {
    if (onboardingRunningRef.current[laneKey]) {
      onboardingPendingRef.current[laneKey] = true;
      return;
    }
    onboardingRunningRef.current[laneKey] = true;
    const abort = new AbortController();
    onboardingAbortRefs.current[laneKey] = abort;
    const questions = decisionLabSpecQuestions(spec);
    const units = statesForEvaluation(id, state);
    const lane = await runLane(
      laneKey,
      units,
      questions,
      abort.signal,
    );
    onboardingRunningRef.current[laneKey] = false;
    const result = lane?.result;
    if (lane && result) {
      const totals = onboardingTotalsRef.current[laneKey];
      const stepCost = estimateUsageCostUsd(
        result.usage,
        computerUseEstimateRates[result.provider],
      );
      const nextTotals = {
        calls: totals.calls + 1,
        elapsedMs: totals.elapsedMs === undefined || lane.elapsedMs === undefined
          ? undefined
          : totals.elapsedMs + lane.elapsedMs,
        estimatedCostUsd: totals.estimatedCostUsd === null || stepCost === null
          ? null
          : totals.estimatedCostUsd + stepCost,
      };
      onboardingTotalsRef.current[laneKey] = nextTotals;
      setLanes(previous => ({
        ...previous,
        [laneKey]: {
          ...lane,
          callCount: nextTotals.calls,
          elapsedMs: nextTotals.elapsedMs,
          estimatedCostUsd: nextTotals.estimatedCostUsd,
        },
      }));
      setOnboardingQuestionIds(previous => ({
        ...previous,
        [laneKey]: nextOnboardingQuestion(state, lane),
      }));
    }
    if (onboardingPendingRef.current[laneKey] && !abort.signal.aborted) {
      onboardingPendingRef.current[laneKey] = false;
      const latestState = onboardingStateRefs.current[laneKey];
      if (latestState) await runOnboardingLane(laneKey, latestState);
    }
  }

  function resetState() {
    if (!profile) return;
    const initialState = profile.examples[exampleIndex].state;
    setStateText(JSON.stringify(initialState, null, 2));
    if (id === "product-onboarding") {
      onboardingStateRefs.current = { left: initialState, right: initialState };
      setOnboardingStates({ left: initialState, right: initialState });
      const firstQuestion = onboardingForm(initialState)[0]?.id ?? null;
      setOnboardingQuestionIds({ left: firstQuestion, right: firstQuestion });
    }
    invalidateResults();
  }

  if (!profile) {
    return (
      <Playground
        title="Decision lab"
        label="Loading decision demo"
        status={loadError || "Loading demo profile…"}
      >
        <div className="decision-lab-loading">
          {loadError || <LoaderCircle className="spin" size={20} aria-hidden="true" />}
        </div>
      </Playground>
    );
  }

  const onboarding = id === "product-onboarding";
  const onboardingForms = Object.fromEntries((["left", "right"] as const).map(laneKey => [
    laneKey,
    onboarding && onboardingStates[laneKey] ? onboardingForm(onboardingStates[laneKey]) : [],
  ])) as Record<LaneKey, OnboardingQuestion[]>;
  const onboardingAnswersByLane = Object.fromEntries(
    (["left", "right"] as const).map(laneKey => [
      laneKey,
      onboarding && onboardingStates[laneKey]
        ? onboardingAnswers(onboardingStates[laneKey])
        : {},
    ]),
  ) as Record<LaneKey, Record<string, string>>;
  const onboardingAnsweredCounts = Object.fromEntries(
    (["left", "right"] as const).map(laneKey => [
      laneKey,
      onboardingForms[laneKey].filter(
        question => question.id in onboardingAnswersByLane[laneKey],
      ).length,
    ]),
  ) as Record<LaneKey, number>;

  return (
    <Playground
      title={profile.title}
      subtitle={profile.description}
      label={`${profile.title} MD1 playground`}
      className="decision-lab classifier-playground"
      status={(
        <>
          <span>
            <span className="status-dot" />
            {running
              ? "Evaluating questions"
              : onboarding ? "Interactive onboarding" : `${profile.corpus_title} workspace`}
          </span>
          <span>
            {spec.length} typed questions
            <span className="playground-status-divider">/</span>
            {onboarding
              ? `${onboardingAnsweredCounts.left}/${onboardingForms.left.length} answered`
              : `${profile.examples.length} corpus items`}
          </span>
          <Link href={profile.source_url} target="_blank" rel="noreferrer">
            Use-case inspiration <ArrowUpRight size={12} aria-hidden="true" />
          </Link>
        </>
      )}
    >
      <PlaygroundPanels
        left={(
          <SpecEditor
            value={spec}
            defaults={defaultSpec}
            disabled={running}
            maxQuestions={defaultSpec.length}
            locks={locks}
            validate={fields => validateDecisionLabSpec(fields, defaultSpec)}
            onValidityChange={setSpecValid}
            onChange={next => {
              setSpec(next);
              setSpecValid(!validateDecisionLabSpec(next, defaultSpec));
              invalidateResults();
            }}
            note="Question IDs, primitive types, and option labels are application-bound. Edit the instructions and evidence descriptions, then rerun MD1 against the spec."
          />
        )}
        center={(
          <section className="playground-pane decision-main-pane" aria-label="MD1 decisions">
            <PlaygroundPaneHeader
              id="decision-main-title"
              title={onboarding ? "Profile setup" : id === "code-reviewer" ? "Code review" : id === "firewall" ? "Action review" : "Support ticket"}
              icon={onboarding ? <ListChecks size={15} /> : id === "code-reviewer" ? <FileCode2 size={15} /> : id === "firewall" ? <ShieldAlert size={15} /> : <Mail size={15} />}
              actions={<div className="decision-header-actions">
                <button type="button" className="classifier-reset" onClick={resetState} disabled={running}>
                  <RotateCcw size={14} aria-hidden="true" /> Reset
                </button>
                <button
                  type="button"
                  className="playground-run"
                  onClick={() => void evaluate()}
                  disabled={
                    !parsedState
                    || !specValid
                    || running
                    || evaluationUnits.length === 0
                    || (onboarding
                      && onboardingAnsweredCounts.left === 0
                      && onboardingAnsweredCounts.right === 0)
                  }
                >
                  {running
                    ? <LoaderCircle className="spin" size={15} aria-hidden="true" />
                    : <Play size={14} fill="currentColor" aria-hidden="true" />}
                  Run
                </button>
              </div>}
            />
            <div className="playground-scroll decision-workspace">
              {!onboarding && (
                <StateViewer
                  id={id}
                  state={parsedState}
                  raw={stateText}
                  disabled={running}
                  onRawChange={value => {
                    setStateText(value);
                    invalidateResults();
                  }}
                />
              )}
              <div className="decision-lanes">
                {(["left"] as const).map((laneKey) => {
                  const form = onboardingForms[laneKey];
                  const answers = onboardingAnswersByLane[laneKey];
                  const lane = lanes[laneKey];
                  const onboardingComplete = lane.status === "complete"
                    && lane.result?.decision.action.startsWith("Personalize for ") === true;
                  const onboardingQuestion = onboardingComplete ? null : form.find(
                    question => question.id === onboardingQuestionIds[laneKey],
                  ) ?? null;
                  const onboardingUnresolved = !onboardingComplete
                    && onboardingQuestion === null
                    && lane.status === "complete"
                    && Boolean(lane.result);
                  return (
                  <DecisionLane
                    key={laneKey}
                    id={id}
                    laneKey={laneKey}
                    lane={lanes[laneKey]}
                    metrics={metrics[laneKey]}
                    onboarding={onboarding ? {
                      question: onboardingQuestion,
                      answer: onboardingQuestion
                        ? answers[onboardingQuestion.id]
                        : undefined,
                      complete: onboardingComplete,
                      unresolved: onboardingUnresolved,
                      disabled: lanes[laneKey].status === "running" || !specValid,
                      onAnswer: answer => {
                        if (onboardingQuestion) {
                          answerOnboarding(laneKey, onboardingQuestion.id, answer);
                        }
                      },
                    } : undefined}
                  />
                  );
                })}
              </div>
              <details className="decision-pricing">
                <summary>Cost estimates</summary>
                <p>
                  Token-based demo estimates, not billing. Actual deployment and contract pricing
                  may differ. MD1: $0.042 per million input tokens, free output.
                </p>
              </details>
            </div>
          </section>
        )}
        right={(
          onboarding ? (
            <OnboardingProgress
              forms={onboardingForms}
              answers={onboardingAnswersByLane}
            />
          ) : (
            <CorpusSidebar
              profile={profile}
              selected={exampleIndex}
              disabled={running}
              onSelect={selectCorpusItem}
            />
          )
        )}
        rightLabel={onboarding ? "Onboarding progress" : profile.corpus_title}
      />
    </Playground>
  );
}

function OnboardingProgress({
  forms,
  answers,
}: {
  forms: Record<LaneKey, OnboardingQuestion[]>;
  answers: Record<LaneKey, Record<string, string>>;
}) {
  return (
    <section className="decision-corpus onboarding-progress" aria-labelledby="onboarding-progress-title">
      <PlaygroundPaneHeader
        id="onboarding-progress-title"
        title="Onboarding progress"
        icon={<ListChecks size={15} />}
      />
      <div className="onboarding-progress-lanes">
        {(["left"] as const).map((laneKey) => (
          <section key={laneKey}>
            <header>
              <strong>{providerDisplayName("pi")}</strong>
              <span className="decision-count">
                {Object.keys(answers[laneKey]).length}/{forms[laneKey].length}
              </span>
            </header>
            <div className="onboarding-progress-list">
              {forms[laneKey].map((question, index) => {
                const selected = question.options.find(
                  option => option.id === answers[laneKey][question.id],
                );
                return (
                  <div key={question.id} className={selected ? "complete" : ""}>
                    <span>
                      {selected
                        ? <CheckCircle2 size={14} />
                        : String(index + 1).padStart(2, "0")}
                    </span>
                    <div>
                      <strong>{question.question}</strong>
                      <small>{selected?.label ?? "Not answered yet"}</small>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </section>
  );
}

function CorpusSidebar({
  profile,
  selected,
  disabled,
  onSelect,
}: {
  profile: DecisionLabProfile;
  selected: number;
  disabled: boolean;
  onSelect: (index: number) => void;
}) {
  return (
    <section className="decision-corpus" aria-labelledby="decision-corpus-title">
      <PlaygroundPaneHeader
        id="decision-corpus-title"
        title={profile.corpus_title}
        icon={<Database size={15} />}
        status={<span className="decision-count">{profile.examples.length}</span>}
      />
      <div className="decision-corpus-list">
        {profile.examples.map((example, index) => (
          <button
            type="button"
            key={example.name}
            className={selected === index ? "active" : ""}
            aria-pressed={selected === index}
            onClick={() => onSelect(index)}
            disabled={disabled}
          >
            <span><FileJson2 size={14} aria-hidden="true" />{String(index + 1).padStart(2, "0")}</span>
            <strong>{example.name}</strong>
            <small>{corpusPreview(example.state)}</small>
          </button>
        ))}
      </div>
    </section>
  );
}

function DecisionLane({
  id,
  laneKey,
  lane,
  metrics,
  onboarding,
}: {
  id: DecisionLabId;
  laneKey: LaneKey;
  lane: LaneState;
  metrics: LaneMetrics;
  onboarding?: {
    question: OnboardingQuestion | null;
    answer?: string;
    complete: boolean;
    unresolved: boolean;
    disabled: boolean;
    onAnswer: (answer: string) => void;
  };
}) {
  const showResult = !onboarding || onboarding.complete || onboarding.unresolved;
  return (
    <article className={`decision-lane ${lane.status}`}>
      {(showResult || lane.status === "running") && <header>
        <div className="decision-lane-heading">
          <span className="decision-lane-icon decision">
            <Zap size={14} />
          </span>
          <h3>{onboarding ? (onboarding.complete ? "Your starting experience" : onboarding.unresolved ? "Decision needs review" : "Next question") : id === "code-reviewer" ? "Review findings" : id === "ticket-router" ? "Routing decision" : "Safety decision"}</h3>
        </div>
        <span>
          {lane.status === "running"
            ? "Deciding…"
            : onboarding ? (onboarding.complete ? "Complete" : onboarding.unresolved ? "Unresolved" : "In progress")
              : formatTime(lane.elapsedMs)}
        </span>
      </header>}
      {onboarding && (
        <OnboardingForm
          laneKey={laneKey}
          question={onboarding.question}
          answer={onboarding.answer}
          complete={onboarding.complete}
          unresolved={onboarding.unresolved}
          disabled={onboarding.disabled}
          onAnswer={onboarding.onAnswer}
        />
      )}
      {showResult && (
        <div className="decision-lane-metrics">
          <span>
            <small>Calls</small>
            <b>{metrics.calls || "—"}</b>
          </span>
          <span>
            <small>{onboarding ? "Total Pi call time" : "Average Pi call"}</small>
            <b>{metrics.elapsedMs === null ? "—" : formatTime(metrics.elapsedMs)}</b>
          </span>
          <span>
            <small>Est. cost</small>
            <b>{formatEstimatedCost(metrics.estimatedCostUsd)}</b>
          </span>
        </div>
      )}
      {lane.status === "idle" && !onboarding && (
        <div className="decision-empty"><Scale size={24} aria-hidden="true" /><p>No decision yet</p></div>
      )}
      {lane.status === "running" && !onboarding && (
        <div className="decision-empty">
          <LoaderCircle className="spin" size={24} aria-hidden="true" />
          <p>Evaluating typed questions.</p>
        </div>
      )}
      {lane.error && <div className="decision-error" role="alert">{lane.error}</div>}
      {lane.batch && <ReviewBatchResults results={lane.batch} />}
      {lane.result && showResult && (
        <>
          <div className="decision-outcome">
            {onboarding?.unresolved
              ? <ShieldAlert size={18} aria-hidden="true" />
              : <CheckCircle2 size={18} aria-hidden="true" />}
            <strong>{lane.result.decision.action}</strong>
          </div>
          <p className="decision-basis">{lane.result.decision.basis}</p>
          <div className="decision-answer-list">
            {Object.entries(lane.result.answers).map(([key, answer]) => (
              <div key={key}>
                <span>{key.replaceAll("_", " ")}</span>
                <strong>{formatAnswer(answer)}</strong>
                {answer.probabilities && (
                  <div className="decision-distribution">
                    {Object.entries(answer.probabilities).map(([label, probability]) => (
                      <span key={label} title={`${label}: ${formatPercent(probability)}`}>
                        <i style={{ width: `${probability * 100}%` }} />
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
          <footer>
            <CircleGauge size={13} aria-hidden="true" />
            Provider-reported input: {usageValue(lane.result.usage)}
          </footer>
        </>
      )}
    </article>
  );
}

function OnboardingForm({
  laneKey,
  question,
  answer,
  complete,
  unresolved,
  disabled,
  onAnswer,
}: {
  laneKey: LaneKey;
  question: OnboardingQuestion | null;
  answer?: string;
  complete: boolean;
  unresolved: boolean;
  disabled: boolean;
  onAnswer: (answer: string) => void;
}) {
  if (!question) {
    return (
      <div className={`onboarding-form${complete ? " complete" : ""}`}>
        {complete && <CheckCircle2 size={22} aria-hidden="true" />}
        <strong>{complete ? "Onboarding complete" : unresolved ? "Onboarding unresolved" : "Run to continue"}</strong>
        {unresolved && <p role="status">The policy still needs more evidence but did not select an unanswered approved question. Review the decision, edit the questions, and rerun or reset.</p>}
      </div>
    );
  }
  return (
    <div
      className="onboarding-form"
      role="group"
      aria-labelledby={`onboarding-question-${laneKey}`}
      aria-disabled={disabled}
    >
      <h4 id={`onboarding-question-${laneKey}`}>{question.question}</h4>
      <div>
        {question.options.map(option => (
          <button
            type="button"
            key={option.id}
            aria-pressed={answer === option.id}
            disabled={disabled}
            onClick={() => onAnswer(option.id)}
          >
            <span className="onboarding-radio" aria-hidden="true" />
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function averagePiLatency(items: ReviewUnitResult[]): number | undefined {
  const timings = items.flatMap(item => item.result?.pi_elapsed_ms !== undefined
    ? [item.result.pi_elapsed_ms] : []);
  return timings.length ? timings.reduce((sum, value) => sum + value, 0) / timings.length : undefined;
}

function laneMetricValues(lane: LaneState): LaneMetrics {
  const results = lane.result
    ? [lane.result]
    : lane.batch?.flatMap(item => item.result ? [item.result] : []) ?? [];
  const calls = lane.callCount ?? lane.batch?.length ?? (lane.result || lane.error ? 1 : 0);
  const complete = lane.status === "complete"
    && results.length > 0
    && (!lane.batch || results.length === lane.batch.length);
  return {
    calls,
    elapsedMs: lane.elapsedMs ?? null,
    estimatedCostUsd: complete
      ? lane.estimatedCostUsd !== undefined
        ? lane.estimatedCostUsd
        : sumEstimatedCosts(results.map(result => estimateUsageCostUsd(
            result.usage,
            computerUseEstimateRates[result.provider],
          )))
      : null,
    complete,
  };
}

function ReviewBatchResults({ results }: { results: ReviewUnitResult[] }) {
  const findings = results.filter(item => item.result?.decision.action.startsWith("Report ")).length;
  const deeper = results.filter(item => item.result?.decision.action === "Needs deeper review").length;
  const clear = results.filter(item => item.result?.decision.action === "No semantic issue found").length;
  return (
    <div className="review-batch-results">
      <div className="review-batch-summary">
        <div><strong>{findings}</strong><span>Findings</span></div>
        <div><strong>{deeper}</strong><span>Deeper review</span></div>
        <div><strong>{clear}</strong><span>Clear</span></div>
      </div>
      <div className="review-batch-list">
        {results.map(item => {
          const signals = reviewRiskSignals(item);
          return (
            <details key={item.id} className={item.error ? "error" : ""}>
              <summary>
                <span><strong>{item.filename}</strong><small>{item.section}</small></span>
                <span className="review-label-result">
                  {signals.map(signal => (
                    <em
                      key={signal.label}
                      data-label={signal.label}
                      data-strength={signal.value === null
                        ? "failed"
                        : signal.value >= 0.7 ? "high" : signal.value >= 0.4 ? "review" : "low"}
                    >
                      {signal.label}
                      {signal.value !== null && <b>{formatPercent(signal.value)}</b>}
                    </em>
                  ))}
                </span>
              </summary>
              <div>
                {item.error
                  ? <p>{item.error}</p>
                  : <>
                      <p><strong>{item.result?.decision.action}</strong> · {item.result?.decision.basis}</p>
                      {item.result && (
                        <dl>
                          {Object.entries(item.result.answers).map(([key, answer]) => (
                            <div key={key}>
                              <dt>{key.replaceAll("_", " ")}</dt>
                              <dd>{formatAnswer(answer)}</dd>
                            </div>
                          ))}
                        </dl>
                      )}
                    </>}
              </div>
            </details>
          );
        })}
      </div>
    </div>
  );
}

function reviewRiskSignals(item: ReviewUnitResult) {
  if (item.error) return [{ label: "failed", value: null }];
  return Object.entries(item.result?.answers ?? {}).flatMap(([signal, answer]) => (
    signal.endsWith("_risk") && typeof answer.value === "number"
      ? [{ label: signal.replace(/_risk$/, ""), value: answer.value }]
      : []
  ));
}

async function evaluateUnit(
  id: DecisionLabId,
  state: Record<string, unknown>,
  questions: ReturnType<typeof decisionLabSpecQuestions>,
  signal: AbortSignal,
) {
  return decisionLabResultSchema.parse(await request(`${id}/evaluate`, {
        method: "POST",
        signal,
        body: JSON.stringify({
          provider: "pi",
          state,
          questions,
        }),
      }));
}

function statesForEvaluation(
  id: DecisionLabId,
  state: Record<string, unknown>,
): EvaluationUnit[] {
  if (id !== "code-reviewer") {
    return [{ id: "selected-state", filename: "", section: "", state }];
  }
  const units = Array.isArray(state.review_units) ? state.review_units : [];
  return units.flatMap((value, index) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return [];
    const unit = value as Record<string, unknown>;
    const filename = typeof unit.filename === "string" ? unit.filename : `file-${index + 1}`;
    const section = typeof unit.section === "string" ? unit.section : `section-${index + 1}`;
    return [{
      id: typeof unit.id === "string" ? unit.id : `${filename}:${section}`,
      filename,
      section,
      state: {
        id: unit.id,
        filename,
        section,
        language: unit.language,
        code: unit.code,
      },
    }];
  });
}

function onboardingForm(state: Record<string, unknown>): OnboardingQuestion[] {
  const fields = Array.isArray(state.form) ? state.form : [];
  return fields.flatMap(value => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return [];
    const field = value as Record<string, unknown>;
    if (typeof field.id !== "string" || typeof field.question !== "string") return [];
    const values = Array.isArray(field.options) ? field.options : [];
    const options = values.flatMap(option => {
      if (!option || typeof option !== "object" || Array.isArray(option)) return [];
      const candidate = option as Record<string, unknown>;
      return typeof candidate.id === "string" && typeof candidate.label === "string"
        ? [{ id: candidate.id, label: candidate.label }]
        : [];
    });
    return options.length ? [{ id: field.id, question: field.question, options }] : [];
  });
}

function onboardingAnswers(state: Record<string, unknown>): Record<string, string> {
  if (!state.answers || typeof state.answers !== "object" || Array.isArray(state.answers)) {
    return {};
  }
  return Object.fromEntries(Object.entries(state.answers).filter(
    (entry): entry is [string, string] => typeof entry[1] === "string",
  ));
}

function nextOnboardingQuestion(
  state: Record<string, unknown>,
  lane: LaneState,
): string | null {
  const action = lane.result?.decision.action;
  if (!action?.startsWith("Ask ")) return null;
  const requested = action.slice("Ask ".length);
  const answers = onboardingAnswers(state);
  return onboardingForm(state).some(question => question.id === requested)
    && !(requested in answers) ? requested : null;
}

function formatAnswer(answer: DecisionLabResult["answers"][string]) {
  if (answer.type === "noul" && typeof answer.value === "number") {
    return formatPercent(answer.value);
  }
  if (answer.type === "score" && typeof answer.value === "number") {
    return `${answer.value.toFixed(2)} / ${answer.max ?? "?"}`;
  }
  const confidence = answer.confidence ?? (
    answer.probabilities ? Math.max(...Object.values(answer.probabilities)) : null
  );
  return `${answer.value}${confidence === null ? "" : ` · ${formatPercent(confidence)}`}`;
}

function usageValue(usage: Record<string, unknown>) {
  const value = usage.input_tokens;
  return typeof value === "number" ? `${value.toLocaleString()} tokens` : "not reported";
}

function corpusPreview(state: Record<string, unknown>) {
  const preferred = ["message", "proposed_action", "summary", "title", "task", "need"];
  for (const key of preferred) {
    if (typeof state[key] === "string") return state[key];
  }

  return JSON.stringify(state);
}
