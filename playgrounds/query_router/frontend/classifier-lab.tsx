"use client";

import { Clock3, LoaderCircle, Play, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { z } from "zod";
import { Playground, PlaygroundPanels } from "@/components/playground/playground";
import { SpecEditor } from "@/components/system-one/spec-editor";
import {
  averageQueryLatency, classifierSpecFields, classifierSpecPrompts, defaultQueries,
  promptSetSchema, resultSchema, validateClassifierSpec,
  type Classification, type PromptSet,
} from "@playgrounds/query_router/frontend/classifier";
import { piCallLatency, request } from "@/lib/backend";
import { primaryModelName } from "@/lib/model-branding";
import type { SpecFieldInput } from "@/lib/system-one-spec";
import "./classifier-playground.css";

const responseSchema = z.object({ results: z.array(resultSchema).min(1) });
const milliseconds = (value: number) => value < 1000 ? `${Math.round(value)} ms` : `${(value / 1000).toFixed(2)} s`;

export function ClassifierLab() {
  const [queries, setQueries] = useState([...defaultQueries]);
  const [newQuery, setNewQuery] = useState("");
  const [prompts, setPrompts] = useState<PromptSet | null>(null);
  const [spec, setSpec] = useState<SpecFieldInput[]>([]);
  const [defaultSpec, setDefaultSpec] = useState<SpecFieldInput[] | null>(null);
  const [specValid, setSpecValid] = useState(false);
  const [loadingSpec, setLoadingSpec] = useState(true);
  const [reloadSpec, setReloadSpec] = useState(0);
  const [results, setResults] = useState<Classification[]>([]);
  const [running, setRunning] = useState(false);
  const [activeRow, setActiveRow] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState<number | null>(null);
  const [error, setError] = useState("");
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);
  useEffect(() => {
    const abort = new AbortController();
    setLoadingSpec(true);
    setError("");
    void (async () => {
      try {
        const loaded = promptSetSchema.parse(await request("classifier/prompts", { signal: abort.signal }));
        const fields = classifierSpecFields(loaded);
        const validationError = validateClassifierSpec(fields);
        if (validationError) throw new Error(validationError);
        setPrompts(loaded);
        setSpec(fields);
        setDefaultSpec(fields);
        setSpecValid(true);
      } catch (caught) {
        if (!abort.signal.aborted) setError(caught instanceof Error ? caught.message : "Could not load the System One questions.");
      } finally {
        if (!abort.signal.aborted) setLoadingSpec(false);
      }
    })();
    return () => abort.abort();
  }, [reloadSpec]);

  function invalidateRun() {
    setResults([]);
    setElapsed(null);
    setError("");
  }

  async function classify() {
    if (!queries.length || running || !prompts || !specValid) return;
    const abort = new AbortController();
    abortRef.current = abort;
    setRunning(true);
    invalidateRun();
    try {
      const completed: Classification[] = [];
      let piTime = 0, timingKnown = true;
      for (const [index, query] of queries.entries()) {
        setActiveRow(index);
        const data = await request("classifier/classify", {
          method: "POST", signal: abort.signal,
          body: JSON.stringify({ provider: "pi", queries: [query], prompts }),
        });
        if (abort.signal.aborted) return;
        completed.push({ ...responseSchema.parse(data).results[0], index });
        const timing = piCallLatency(data);
        timingKnown = timingKnown && timing !== undefined;
        piTime += timing ?? 0;
        setResults([...completed]);
        setElapsed(timingKnown ? piTime : null);
      }
    } catch (caught) {
      if (!abort.signal.aborted) setError(caught instanceof Error ? caught.message : "Classification failed.");
    } finally {
      if (!abort.signal.aborted) {
        setRunning(false);
        setActiveRow(null);
      }
      abortRef.current = null;
    }
  }

  function addQuery(event: FormEvent) {
    event.preventDefault();
    const query = newQuery.trim();
    if (!query || queries.length >= 24) return;
    setQueries(previous => [...previous, query]);
    setNewQuery("");
    invalidateRun();
  }

  const latency = elapsed === null ? null : averageQueryLatency(elapsed, results.length);

  return (
    <Playground className="classifier-playground" label="Query router playground" title="Query router" subtitle="Typed MD1 labels"
      status={<><span><span className="status-dot" />{running ? "Classifying queries" : "Query workspace"}</span><span>2 Choice questions<span className="playground-status-divider">/</span>{queries.length} queries</span></>}
    >
      <PlaygroundPanels left={defaultSpec ? (
        <SpecEditor value={spec} defaults={defaultSpec} disabled={running} maxQuestions={2}
          locks={{ requirement: { type: "choice", options: true }, breadth: { type: "choice", options: true } }}
          validate={validateClassifierSpec} onValidityChange={setSpecValid}
          onChange={next => {
            setSpec(next);
            if (!validateClassifierSpec(next)) setPrompts(classifierSpecPrompts(next));
            invalidateRun();
          }}
          note="Edit instructions and evidence descriptions. The two application-bound Choice questions keep their option labels and types."
        />
      ) : (
        <section className="spec-editor" aria-label="Typed Questions" aria-busy={loadingSpec}>
          <div className="spec-heading"><h2>Typed Questions</h2></div>
          <div className="classifier-spec-loading">
            {loadingSpec ? <><LoaderCircle className="spin" size={16} /><p>Loading default questions…</p></> : <><p className="spec-error" role="alert">{error}</p><button className="playground-secondary" onClick={() => setReloadSpec(previous => previous + 1)}>Retry loading questions</button></>}
          </div>
        </section>
      )} center={(
        <section className="playground-pane classifier-main-pane" aria-label="Query classification">
          <header className="classifier-body-toolbar"><strong>Classify queries</strong>
            <div className="classifier-actions">
              <button className="classifier-reset" disabled={running} onClick={() => { setQueries([...defaultQueries]); setNewQuery(""); invalidateRun(); }}><RotateCcw size={14} /> Reset</button>
              <button className="playground-run" onClick={() => void classify()} disabled={running || !queries.length || !specValid || !prompts}>
                {running ? <LoaderCircle className="spin" size={15} /> : <Play size={14} fill="currentColor" />} Run
              </button>
            </div>
          </header>
          <div className="playground-scroll">
            {error && defaultSpec && <div className="classifier-error" role="alert">{error}</div>}
            <div className="metric-row"><div className="metric-card"><span><Clock3 size={15} />{primaryModelName} / query</span><strong>{running ? `${results.length}/${queries.length}` : latency === null ? "—" : milliseconds(latency)}</strong></div></div>
            <form className="query-add" onSubmit={addQuery}>
              <Plus size={15} /><input aria-label="Add a test query" value={newQuery} onChange={event => setNewQuery(event.target.value)} placeholder="Add another test query…" disabled={running || queries.length >= 24} maxLength={4000} />
              <button disabled={running || !newQuery.trim() || queries.length >= 24}>Add query</button>
            </form>
            <div className="classification-list">
              <div className="classification-table-head"><span>#</span><span>Query</span><strong>{primaryModelName} labels</strong><span>Actions</span></div>
              {queries.map((query, index) => {
                const result = results.find(item => item.index === index);
                return <div className="classification-row" key={`${index}-${query}`}>
                  <div className="query-index">{String(index + 1).padStart(2, "0")}</div>
                  <div className="query-copy"><p>{query}</p></div>
                  <span className="label-group system-one" aria-label={`${primaryModelName.toUpperCase()} labels`}>
                    {result && <><em className="requirement-label">{result.requirement.label}</em><em className="breadth-label">Breadth {result.breadth.label === "10" ? "10+" : result.breadth.label}</em></>}
                    {activeRow === index && <em className="label-loading">Classifying…</em>}
                  </span>
                  <div className="query-row-actions"><button aria-label={`Remove query ${index + 1}`} disabled={running || queries.length === 1} onClick={() => { setQueries(previous => previous.filter((_, item) => item !== index)); invalidateRun(); }}><Trash2 size={13} /></button></div>
                </div>;
              })}
            </div>
          </div>
        </section>
      )} />
    </Playground>
  );
}
