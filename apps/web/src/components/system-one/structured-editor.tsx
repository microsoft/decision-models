"use client";

import { useId, useState, type ReactNode } from "react";
import { Check, ChevronDown, Code2, Copy, Plus, RotateCcw, SlidersHorizontal } from "lucide-react";
import { SyntaxEditor } from "@/components/code-editor/syntax-editor";
import "./spec-editor.css";

export function EditorField({ name, index, type, icon, opened, className = "", children }: {
  name: string; index: number; type: string; icon: ReactNode; opened: boolean;
  className?: string; children: ReactNode;
}) {
  return (
    <details className={`spec-field ${className}`} open={opened}>
      <summary><span className="spec-question-icon">{icon}</span>
        <span className="spec-index">{String(index + 1).padStart(2, "0")}</span>
        <strong>{name}</strong><small className="spec-type">{type}</small><ChevronDown size={13} />
      </summary>
      <div className="spec-field-body">{children}</div>
    </details>
  );
}

export function StructuredEditor<T>({
  title, noun, value, defaults, onChange, onValidityChange, disabled = false,
  maxFields, customized, validate, serialize, parse, addField, renderField, note,
}: {
  title: string; noun: "questions" | "fields"; value: T[]; defaults: T[];
  onChange: (value: T[]) => void; onValidityChange?: (valid: boolean) => void;
  disabled?: boolean; maxFields: number; customized: boolean;
  validate: (value: T[]) => string | null | undefined;
  serialize: (value: T[]) => unknown; parse: (text: string) => T[];
  addField: (value: T[]) => T;
  renderField: (field: T, index: number, controls: {
    opened: boolean; update: (patch: Partial<T>) => void; remove: () => void;
  }) => ReactNode;
  note?: string;
}) {
  const id = useId();
  const [tab, setTab] = useState<"editor" | "code">("editor");
  const [draft, setDraft] = useState("");
  const [codeError, setCodeError] = useState("");
  const [copyState, setCopyState] = useState("");
  const [opened, setOpened] = useState(0);
  const error = validate(value);
  const label = noun === "questions" ? "question" : "field";
  const codeLabel = noun === "questions" ? "Questions JSON" : "Fields JSON";

  function commit(next: T[]) {
    onChange(next);
    onValidityChange?.(!validate(next));
    setCopyState("");
    setCodeError("");
  }

  function showCode() {
    if (error) return;
    setDraft(JSON.stringify(serialize(value), null, 2));
    setCodeError("");
    setCopyState("");
    setTab("code");
  }

  function editCode(text: string) {
    setDraft(text);
    try {
      const next = parse(text);
      const error = validate(next);
      if (error) throw new Error(error);
      commit(next);
    } catch (caught) {
      setCopyState("");
      setCodeError(caught instanceof Error ? caught.message : `Invalid ${noun} JSON.`);
      onValidityChange?.(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(draft);
      setCopyState("Copied");
    } catch {
      setCopyState("Could not copy. Select the JSON and copy it manually.");
    }
  }

  return (
    <section className="spec-editor" aria-labelledby={`${id}-title`}>
      <div className="spec-heading">
        <div><SlidersHorizontal size={15} /><h2 id={`${id}-title`}>{title}</h2><span className="spec-count">{value.length}</span></div>
        <div className="spec-actions">
          <button aria-label="Reset defaults" title="Reset defaults" disabled={disabled || (!customized && !codeError)}
            onClick={() => { commit(defaults); setOpened(0); setDraft(JSON.stringify(serialize(defaults), null, 2)); }}>
            <RotateCcw size={13} />
          </button>
          <button aria-label={`Add ${label}`} title={`Add ${label}`} disabled={disabled || value.length >= maxFields || tab === "code"}
            onClick={() => { setOpened(value.length); commit([...value, addField(value)]); }}><Plus size={13} /></button>
        </div>
      </div>
      <div className="spec-tabs" role="tablist" aria-label={`${noun === "questions" ? "Questions" : "Fields"} view`}>
        <button id={`${id}-editor-tab`} role="tab" aria-selected={tab === "editor"} aria-controls={`${id}-editor`}
          disabled={!!codeError} tabIndex={tab === "editor" ? 0 : -1}
          onClick={() => { setTab("editor"); onValidityChange?.(!error); }} onKeyDown={event => {
            if (event.key === "ArrowRight" && !error) { showCode(); document.getElementById(`${id}-code-tab`)?.focus(); }
          }}>Editor</button>
        <button id={`${id}-code-tab`} role="tab" aria-selected={tab === "code"} aria-controls={`${id}-code`}
          disabled={!!error} tabIndex={tab === "code" ? 0 : -1}
          onClick={() => { if (tab === "editor") showCode(); }} onKeyDown={event => {
            if (event.key === "ArrowLeft" && !codeError) { setTab("editor"); onValidityChange?.(!error); document.getElementById(`${id}-editor-tab`)?.focus(); }
          }}><Code2 size={12} />Code</button>
        <span>{customized ? `Custom ${noun}` : `Default ${noun}`}</span>
      </div>
      {tab === "code" ? (
        <div id={`${id}-code`} role="tabpanel" aria-labelledby={`${id}-code-tab`} className="spec-scroll spec-code">
          <div className="spec-code-heading"><span>API {noun} · JSON</span>
            <button onClick={() => void copy()} disabled={!!codeError}>{copyState === "Copied" ? <Check size={12} /> : <Copy size={12} />} Copy JSON</button>
          </div>
          <SyntaxEditor value={draft} language="json" label={codeLabel} readOnly={disabled} onChange={editCode} />
          {codeError && <p className="spec-error" role="alert">{codeError}</p>}
          {copyState && <p role="status">{copyState}</p>}
          {note && <p className="spec-note">{note}</p>}
        </div>
      ) : (
        <div id={`${id}-editor`} role="tabpanel" aria-labelledby={`${id}-editor-tab`} className="spec-scroll">
          {value.map((field, index) => renderField(field, index, {
            opened: index === opened,
            update: patch => commit(value.map((field, current) => current === index ? { ...field, ...patch } : field)),
            remove: () => { setOpened(0); commit(value.filter((_, current) => current !== index)); },
          }))}
          {error && <p className="spec-error" role="alert">{error}</p>}
          {note && <p className="spec-note">{note}</p>}
        </div>
      )}
    </section>
  );
}
