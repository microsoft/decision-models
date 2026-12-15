"use client";

import Editor from "react-simple-code-editor";
import Prism from "prismjs";
import { useId } from "react";
import "prismjs/components/prism-go";
import "prismjs/components/prism-java";
import "prismjs/components/prism-json";
import "prismjs/components/prism-python";
import "prismjs/components/prism-rust";
import "prismjs/components/prism-sql";
import "prismjs/components/prism-typescript";
import "./syntax-editor.css";

export type SyntaxLanguage =
  | "go"
  | "java"
  | "json"
  | "python"
  | "rust"
  | "sql"
  | "typescript";

export function SyntaxEditor({
  value,
  language,
  label,
  readOnly = false,
  className = "",
  onChange,
}: {
  value: string;
  language: SyntaxLanguage;
  label: string;
  readOnly?: boolean;
  className?: string;
  onChange?: (value: string) => void;
}) {
  const id = useId();
  const grammar = Prism.languages[language];
  return (
    <>
      <label className="syntax-editor-label" htmlFor={id}>{label}</label>
      <Editor
        value={value}
        onValueChange={next => onChange?.(next)}
        highlight={code => Prism.highlight(code, grammar, language)}
        padding={12}
        readOnly={readOnly}
        textareaId={id}
        className={`syntax-editor language-${language} ${className}`.trim()}
        textareaClassName="syntax-editor-input"
        preClassName="syntax-editor-highlight"
        spellCheck={false}
      />
    </>
  );
}

export function syntaxLanguage(value: unknown): Exclude<SyntaxLanguage, "json"> {
  if (
    value === "go"
    || value === "java"
    || value === "python"
    || value === "rust"
    || value === "sql"
  ) return value;
  return "typescript";
}
