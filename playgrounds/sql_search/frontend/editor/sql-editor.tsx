"use client";
import { useEffect, useRef } from "react";
import { EditorView, keymap } from "@codemirror/view";
import { Compartment, EditorState, Prec } from "@codemirror/state";
import { sql } from "@codemirror/lang-sql";
import { basicSetup } from "codemirror";
import { useTheme } from "./use-theme";
import { sqlEditorTheme } from "./sql-editor-theme";

function useSqlEditor(value: string, onChange: (value: string) => void, run: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorView | null>(null);
  const themeConfig = useRef(new Compartment());
  const callbacks = useRef({ onChange, run });
  useEffect(() => { callbacks.current = { onChange, run }; }, [onChange, run]);
  const theme = useTheme();
  useEffect(() => {
    if (!ref.current) return;
    const view = new EditorView({
      parent: ref.current,
      state: EditorState.create({ doc: value, extensions: [
        basicSetup, sql(), EditorView.lineWrapping,
        EditorView.contentAttributes.of({ "aria-label": "SQL query" }),
        Prec.high(keymap.of([{ key: "Mod-Enter", run: () => { callbacks.current.run(); return true; } }])),
        EditorView.updateListener.of(update => { if (update.docChanged) callbacks.current.onChange(update.state.doc.toString()); }),
        themeConfig.current.of(sqlEditorTheme(theme === "dark")),
      ] }),
    });
    editor.current = view;
    return () => { view.destroy(); editor.current = null; };
    // The editor owns its live document; changes are sent upward, not replayed into it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    editor.current?.dispatch({ effects: themeConfig.current.reconfigure(sqlEditorTheme(theme === "dark")) });
  }, [theme]);
  return ref;
}
export function SqlEditor({ value, onChange, onRun, running, disabled = false, showRunButton = true }: { value: string; onChange: (value: string) => void; onRun: () => void; running: boolean; disabled?: boolean; showRunButton?: boolean }) {
  const run = () => { if (!running && !disabled) onRun(); };
  const ref = useSqlEditor(value, onChange, run);
  return <div><div className="dataset-sql-editor" ref={ref} />{showRunButton && <button className="button secondary" disabled={running || disabled} onClick={run}>{running ? "Running..." : "Run SQL"} <kbd>Ctrl/⌘ Enter</kbd></button>}</div>;
}
