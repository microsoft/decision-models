"use client";

import { useEffect, useRef, useState } from "react";
import { Braces, ChevronDown, CircleStop, Code2, Database, Play, Search } from "lucide-react";
import { SqlEditor } from "@playgrounds/sql_search/frontend/editor/sql-editor";
import { Playground, PlaygroundPanels, PlaygroundPaneHeader } from "@/components/playground/playground";
import { SpecEditor } from "@/components/system-one/spec-editor";
import { Select } from "@/components/ui/select";
import { SQLInstallDialog } from "./sql-install-dialog";
import { fieldsFromQuestions, specQuestions, type SpecFieldInput } from "@/lib/system-one-spec";
import { cancelSQL, displayCell, executeSQL, loadCorpus, validateSQLSpec, type Corpus, type SQLResult } from "@playgrounds/sql_search/frontend/sql-search";
import "./sql-search.css";

export function SQLSearchLab({ installScript }: { installScript: string }) {
  const [corpus, setCorpus] = useState<Corpus | null>(null);
  const [sql, setSql] = useState("");
  const [spec, setSpec] = useState<SpecFieldInput[]>([]);
  const [specValid, setSpecValid] = useState(true);
  const [example, setExample] = useState("0");
  const [editorKey, setEditorKey] = useState(0);
  const [tableIndex, setTableIndex] = useState(0);
  const [selectedRow, setSelectedRow] = useState(0);
  const [result, setResult] = useState<SQLResult | null>(null);
  const [error, setError] = useState("");
  const [running, setRunning] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const active = useRef<{ id: string; controller: AbortController } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    loadCorpus(controller.signal).then(value => {
      setCorpus(value);
      setSpec(fieldsFromQuestions(value.questions));
      setSql(value.examples[0].sql);
      setEditorKey(key => key + 1);
    }).catch(error => {
      if (!controller.signal.aborted) setError(error instanceof Error ? error.message : "Could not load corpus.");
    });
    return () => { controller.abort(); active.current?.controller.abort(); };
  }, []);

  async function run() {
    if (active.current || !sql.trim() || !specValid || validateSQLSpec(spec)) return;
    const execution = { id: crypto.randomUUID(), controller: new AbortController() };
    active.current = execution;
    setRunning(true);
    setError("");
    setResult(null);
    try {
      const value = await executeSQL(sql, execution.id, execution.controller.signal, specQuestions(spec));
      if (active.current === execution) setResult(value);
    } catch (error) {
      if (active.current === execution && !execution.controller.signal.aborted) {
        setError(error instanceof Error ? error.message : "SQL execution failed.");
      }
    } finally {
      if (active.current === execution) {
        active.current = null;
        setRunning(false);
        setCancelling(false);
      }
    }
  }

  async function cancel() {
    const execution = active.current;
    if (!execution || cancelling) return;
    setCancelling(true);
    try {
      await cancelSQL(execution.id);
      if (active.current === execution) {
        execution.controller.abort();
        setError("SQL execution cancelled. Already-started model requests may still incur usage.");
      }
    } catch (error) {
      if (active.current === execution) {
        execution.controller.abort();
        setError(`${error instanceof Error ? error.message : "Cancellation failed."} Stopped waiting and disconnected the query. Already-started model requests may still incur usage.`);
      }
    } finally {
      setCancelling(false);
    }
  }

  const table = corpus?.tables[tableIndex];
  const usageKnown = result?.usage.every(usage => usage.input_tokens !== undefined && usage.output_tokens !== undefined);
  return <Playground title="SQL Search" subtitle="SQL for facts. Decision-1 for meaning."
    label="Embedded SQL search playground" className="sql-search"
    status={<><span><span className="status-dot" />{running ? "Executing SQL" : "Embedded DuckDB"}</span>
      <span>1 Noul question<span className="playground-status-divider">/</span>Read-only synthetic data<span className="playground-status-divider">/</span>Shared Pi backend</span></>}>
    {error && <p role="alert" className="sql-search-error">{error}</p>}
    {!corpus ? <p role="status" className="sql-search-loading">{error ? "Corpus unavailable. Reload after checking the backend." : "Loading sample corpus..."}</p>
      : <PlaygroundPanels left={(
        <SpecEditor value={spec} defaults={fieldsFromQuestions(corpus.questions)} onChange={setSpec}
          disabled={running} onValidityChange={setSpecValid} validate={validateSQLSpec}
          locks={{ match: { type: "noul" } }} maxQuestions={1}
          note="This matching policy is used by md1() and md1_prob(). The condition stays in your SQL; each content/condition pair becomes a separately bound Noul question. SQL owns thresholds and execution. Edits apply to the next query."
        />
      )} rightLabel="Sample corpus" right={(
        <section className="playground-pane sql-search-corpus" aria-labelledby="sql-corpus-title">
          <PlaygroundPaneHeader id="sql-corpus-title" title="Corpus" icon={<Database size={16} />}
            actions={<div className="playground-selector"><span>Starter query</span>
              <Select label="Starter query" value={example} disabled={running}
                options={[...corpus.examples.map((item, index) => ({ value: String(index), label: item.title })),
                  { value: "custom", label: "Custom SQL", disabled: true }]}
                onChange={value => {
                  setExample(value); setSql(corpus.examples[Number(value)].sql); setEditorKey(key => key + 1);
                }} />
            </div>} />
          <div className="sql-search-pane-body">
            <p>150 authored synthetic tickets from 30 scenarios. Not a natural-data benchmark.</p>
            <label>Table <select value={tableIndex} onChange={event => {
              setTableIndex(Number(event.target.value)); setSelectedRow(0);
            }}>{corpus.tables.map((table, index) => <option key={table.name} value={index}>{table.name} ({table.rows.length})</option>)}</select></label>
            {table && <>
              <dl className="sql-search-schema">{Object.entries(table.columns).map(([name, type]) =>
                <div key={name}><dt><code>{name}</code></dt><dd>{type}</dd></div>)}</dl>
              <label>Inspect row <select value={selectedRow} onChange={event => setSelectedRow(Number(event.target.value))}>
                {table.rows.map((row, index) => <option key={index} value={index}>
                  {displayCell(row.id ?? row.name)}{row.subject ? ` / ${row.subject}` : ""}
                </option>)}
              </select></label>
              <dl className="sql-search-inspector">{Object.entries(table.rows[selectedRow]).map(([name, value]) =>
                <div key={name}><dt>{name}</dt><dd>{displayCell(value)}</dd></div>)}</dl>
            </>}
            <details><summary>Corpus provenance</summary><p>{corpus.version}</p><code>{corpus.hash}</code></details>
          </div>
        </section>
      )} center={(
        <section className="playground-pane sql-search-query" aria-labelledby="sql-query-title">
          <PlaygroundPaneHeader id="sql-query-title" title="SQL query" icon={<Search size={16} />}
            status={<span className={`playground-run-status ${running ? "running" : ""}`}><i aria-hidden="true" />{running ? "Running" : "Ready"}</span>}
            actions={<>
              <button className="playground-run" title="Run SQL (Ctrl/⌘ Enter)"
                disabled={running || !specValid || !sql.trim()} onClick={() => void run()}>
                <Play size={14} fill="currentColor" aria-hidden="true" /> Run SQL
              </button>
              {running && <button className="playground-secondary playground-stop" disabled={cancelling} onClick={() => void cancel()}>
                <CircleStop size={14} aria-hidden="true" />{cancelling ? "Cancelling..." : "Cancel query"}
              </button>}
            </>} />
          <div className="sql-search-pane-body">
            <p>{corpus.model.configured
              ? `Shared Pi backend: ${corpus.model.name}. Access is verified on each call.`
              : "Pi is not configured. Corpus browsing and ordinary SQL still work."}</p>
            <div className="sql-search-editor">
              <div className="sql-search-editor-toolbar">
                <span><Code2 size={14} aria-hidden="true" />SQL editor<span className="sql-search-editor-badge">DuckDB</span></span>
                <kbd title="Run query with Control or Command and Enter">Ctrl/⌘ Enter</kbd>
              </div>
              <SqlEditor key={editorKey} value={sql} onChange={value => { setSql(value); setExample("custom"); }}
                onRun={() => void run()} running={running} disabled={!specValid || !sql.trim()} showRunButton={false} />
            </div>
            <div className="sql-search-reference">
            <details className="sql-search-functions">
              <summary>
                <span className="sql-search-reference-icon"><Braces size={16} aria-hidden="true" /></span>
                <span className="sql-search-reference-title"><strong>SQL functions and limits</strong><small>Semantic predicates and execution budgets</small></span>
                <ChevronDown size={15} className="sql-search-reference-chevron" aria-hidden="true" />
              </summary>
              <div className="sql-search-reference-body">
                <div className="sql-search-function">
                  <div className="sql-search-signature"><code>md1_prob(content, condition)</code><span>DOUBLE</span></div>
                  <p>Returns the Noul yes probability, from 0 to 1.</p>
                </div>
                <div className="sql-search-function">
                  <div className="sql-search-signature"><code>md1(content, condition [, threshold])</code><span>BOOLEAN</span></div>
                  <p>True when probability ≥ threshold. The default of 0.5 is illustrative, not calibrated.</p>
                </div>
                <p>Pass text such as <code>body</code> or <code>subject || &#39; &#39; || body</code>. NULL inputs yield NULL without inference.</p>
                <dl className="sql-search-limits">
                  <div><dt>Evaluations</dt><dd>{corpus.limits.evaluation_pairs} pairs</dd></div>
                  <div><dt>Output</dt><dd>{corpus.limits.result_rows} rows</dd></div>
                  <div><dt>Deadline</dt><dd>{corpus.limits.timeout_seconds} seconds</dd></div>
                </dl>
                <p className="sql-search-budget-note"><strong>LIMIT caps output, not model work.</strong> Ranking may score every candidate.</p>
              </div>
            </details>
            <SQLInstallDialog script={installScript} />
            </div>
            <section aria-labelledby="sql-results-title" aria-live="polite">
              <h3 id="sql-results-title">Results</h3>
              {running && <p role="status">Running SQL and any required MD1 judgments...</p>}
              {!running && !result && <p>Run a query to inspect its results.</p>}
              {result && <>
                <p>{result.rows.length} rows · {result.pi_elapsed_ms === undefined ? "No Pi timing" : `${Math.round(result.pi_elapsed_ms)} ms Pi calls`} · {result.evaluated_pairs} evaluated pairs · {result.requests} model requests · {result.cache_hits} cache hits</p>
                {result.truncated && <p className="sql-search-warning">Output truncated at the row or byte limit. This does not limit inference work.</p>}
                {result.rows.length === 0 ? <p>No rows matched this query.</p> : <div className="sql-search-results-scroll">
                  <table><thead><tr>{result.columns.map((column, index) => <th key={index} scope="col">
                    {column.name}<small>{column.type}</small>
                  </th>)}</tr></thead><tbody>{result.rows.map((row, index) => <tr key={index}>
                    {row.map((value, cell) => <td key={cell}>{displayCell(value)}</td>)}
                  </tr>)}</tbody></table>
                </div>}
                <details><summary>Execution details</summary>
                  <p>Provider: {result.provider} · Model: {result.model} · Question version: {result.question_version}</p>
                  <p>Question fingerprint: <code>{result.question_hash}</code></p>
                  <pre>{JSON.stringify({ questions: result.questions }, null, 2)}</pre>
                  <p>{result.requests === 0 ? "No model calls." : usageKnown
                    ? `Provider-reported tokens: ${result.usage.reduce((sum, usage) => sum + (usage.input_tokens ?? 0), 0)} input / ${result.usage.reduce((sum, usage) => sum + (usage.output_tokens ?? 0), 0)} output.`
                    : "Some token usage was not reported by the provider."}</p>
                  <p>Cache is private to this query. Running it again can incur new model usage.</p>
                  <code>{result.execution_id}</code>
                </details>
              </>}
            </section>
          </div>
        </section>
      )} />}
  </Playground>;
}
