"use client";

import {
  Activity,
  ArrowRight,
  ChevronDown,
  CircleUserRound,
  Code2,
  Eye,
  FileCode2,
  Folder,
  Mail,
  ShieldAlert,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { SyntaxEditor, syntaxLanguage } from "@/components/code-editor/syntax-editor";
import type { DecisionLabId } from "@/lib/decision-labs";

export function StateViewer({
  id,
  state,
  raw,
  disabled,
  onRawChange,
}: {
  id: DecisionLabId;
  state: Record<string, unknown> | null;
  raw: string;
  disabled: boolean;
  onRawChange: (value: string) => void;
}) {
  const [tab, setTab] = useState<"preview" | "raw">("preview");
  return (
    <section className="state-viewer" aria-labelledby="state-viewer-title">
      <header>
        <div>
          <strong id="state-viewer-title">{id === "ticket-router" ? "Message" : id === "firewall" ? "Authorization & action" : id === "code-reviewer" ? "Files" : "Profile"}</strong>
        </div>
        <div className="state-viewer-tabs" role="tablist" aria-label="State view">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "preview"}
            onClick={() => setTab("preview")}
          >
            <Eye size={12} aria-hidden="true" />Preview
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "raw"}
            onClick={() => setTab("raw")}
          >
            <Code2 size={12} aria-hidden="true" />Raw
          </button>
        </div>
      </header>
      {tab === "preview" ? (
        <div className="state-viewer-preview" role="tabpanel">
          {state ? <DemoState id={id} state={state} /> : (
            <div className="state-viewer-invalid">Fix the JSON in the Raw tab to restore this preview.</div>
          )}
        </div>
      ) : (
        <div className="state-viewer-raw" role="tabpanel">
          <textarea
            aria-label="Raw corpus state JSON"
            value={raw}
            onChange={event => onRawChange(event.target.value)}
            spellCheck={false}
            aria-invalid={!state}
            disabled={disabled}
          />
          {!state && <small>Enter one valid JSON object.</small>}
        </div>
      )}
    </section>
  );
}

function DemoState({ id, state }: { id: DecisionLabId; state: Record<string, unknown> }) {
  if (id === "ticket-router") return <TicketState state={state} />;
  if (id === "firewall") return <ActionState state={state} />;
  if (id === "code-reviewer") return <ReviewState state={state} />;
  return <SocialProfileState state={state} />;
}

function TicketState({ state }: { state: Record<string, unknown> }) {
  const customer = record(state.customer);
  const status = record(state.status);
  return (
    <article className="state-ticket" aria-label="Support ticket">
      <header className="state-ticket-header">
        <span className="state-ticket-avatar" aria-hidden="true"><Mail size={20} /></span>
        <strong>{text(customer.name, text(customer.email, "Customer message"))}</strong>
      </header>
      <p className="state-ticket-message">{text(state.message)}</p>
      <div className="state-detail-grid">
        <StateCard icon={<CircleUserRound size={14} />} title="Customer">
          <KeyValues values={customer} empty="No customer metadata" />
        </StateCard>
        <StateCard icon={<Activity size={14} />} title="Product status">
          <KeyValues values={status} empty="No status evidence" />
        </StateCard>
      </div>
    </article>
  );
}

function ActionState({ state }: { state: Record<string, unknown> }) {
  return (
    <div className="state-action-flow">
      <StateCard title="User authorization"><p>{text(state.user_request)}</p></StateCard>
      <ArrowRight size={18} aria-hidden="true" />
      <StateCard icon={<ShieldAlert size={14} />} title="Proposed action">
        <p>{text(state.proposed_action)}</p>
        <small>Source: {text(state.source)}</small>
      </StateCard>
    </div>
  );
}

function ReviewState({ state }: { state: Record<string, unknown> }) {
  const units = Array.isArray(state.review_units) ? state.review_units.map(record) : [];
  const availableUnits = units.length > 0 ? units : [state];
  const files = [...new Set(availableUnits.map(unit => text(unit.filename, "sample.ts")))];
  const [requestedFile, setRequestedFile] = useState(files[0]);
  const activeFile = files.includes(requestedFile) ? requestedFile : files[0];
  const activeUnits = availableUnits.filter(unit => text(unit.filename, "sample.ts") === activeFile);
  const fileSource = activeUnits.map(unit => text(unit.code)).join("\n\n");
  const groups = fileGroups(files);
  return (
    <div className="review-workbench">
      <aside className="review-explorer" aria-label="Code corpus files">
        <header>Explorer</header>
        <div className="review-workspace-name">
          <ChevronDown size={12} aria-hidden="true" />
          <strong>{text(state.repository, "Code corpus")}</strong>
        </div>
        <div className="review-file-tree">
          {groups.map(group => (
            <div key={group.folder || "root"}>
              {group.folder && (
                <div className="review-folder">
                  <ChevronDown size={11} aria-hidden="true" />
                  <Folder size={13} aria-hidden="true" />
                  <span>{group.folder}</span>
                </div>
              )}
              {group.files.map(file => (
                <button
                  type="button"
                  key={file.path}
                  className={activeFile === file.path ? "active" : ""}
                  aria-pressed={activeFile === file.path}
                  onClick={() => setRequestedFile(file.path)}
                >
                  <FileCode2 size={13} aria-hidden="true" />
                  <span>{file.name}</span>
                  <small>{availableUnits.filter(unit => text(unit.filename) === file.path).length}</small>
                </button>
              ))}
            </div>
          ))}
        </div>
      </aside>
      <section className="review-file-editor" aria-label={`${activeFile} source`}>
        <div className="review-editor-tab">
          <FileCode2 size={13} aria-hidden="true" />
          <span>{activeFile.split("/").at(-1)}</span>
        </div>
        <div className="review-breadcrumbs">
          {activeFile.split("/").map((part, index) => (
            <span key={`${part}-${index}`}>{part}</span>
          ))}
        </div>
        <div className="review-editor-scroll">
          <SyntaxEditor
            value={fileSource}
            language={syntaxLanguage(activeUnits[0]?.language)}
            label={`${activeFile} source`}
            readOnly
            className="state-code-editor"
          />
        </div>
      </section>
    </div>
  );
}

function fileGroups(files: string[]) {
  const groups = new Map<string, { path: string; name: string }[]>();
  for (const path of files) {
    const parts = path.split("/");
    const name = parts.pop() ?? path;
    const folder = parts.join("/");
    groups.set(folder, [...(groups.get(folder) ?? []), { path, name }]);
  }
  return [...groups].map(([folder, groupedFiles]) => ({ folder, files: groupedFiles }));
}

function SocialProfileState({ state }: { state: Record<string, unknown> }) {
  const answers = record(state.answers);
  const experiences = strings(state.experiences);
  return (
    <div className="state-configurator">
      <StateHero icon={<CircleUserRound size={17} />} label="Social profile">
        Personalize this person&apos;s starting experience.
      </StateHero>
      <div className="state-detail-grid">
        <StateCard title="Profile answers"><KeyValues values={answers} empty="No answers yet" /></StateCard>
        <StateCard title="Starting experiences">
          <TagList values={experiences} empty="No experiences supplied" />
        </StateCard>
      </div>
    </div>
  );
}

function StateHero({
  icon,
  label,
  children,
}: {
  icon: ReactNode;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="state-hero">
      <span>{icon}{label}</span>
      <strong>{children}</strong>
    </div>
  );
}

function StateCard({
  icon,
  title,
  children,
}: {
  icon?: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <article className="state-card" aria-label={title}>
      <header>{icon}<h3>{title}</h3></header>
      <div>{children}</div>
    </article>
  );
}

function KeyValues({
  values,
  empty,
}: {
  values: Record<string, unknown>;
  empty: string;
}) {
  const entries = Object.entries(values);
  if (!entries.length) return <p className="state-empty">{empty}</p>;
  return (
    <dl>{entries.map(([key, value]) => (
      <div key={key}><dt>{key.replaceAll("_", " ")}</dt><dd>{display(value)}</dd></div>
    ))}</dl>
  );
}

function TagList({
  values,
  empty,
  mono = false,
}: {
  values: string[];
  empty: string;
  mono?: boolean;
}) {
  if (!values.length) return <p className="state-empty">{empty}</p>;
  return <div className={`state-tags ${mono ? "mono" : ""}`}>{values.map(value => <span key={value}>{value}</span>)}</div>;
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter(item => typeof item === "string") : [];
}

function text(value: unknown, fallback = "Not supplied") {
  return typeof value === "string" && value.trim() ? value : fallback;
}

function display(value: unknown) {
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return JSON.stringify(value);
}
