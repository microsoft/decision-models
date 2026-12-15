import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
import { tags } from "@lezer/highlight";

export function sqlHighlightStyle(dark: boolean) {
  return HighlightStyle.define([
    { tag: tags.keyword, color: dark ? "#c4b5fd" : "#6d28d9" },
    { tag: tags.string, color: dark ? "#bef264" : "#3f6212" },
    { tag: tags.number, color: dark ? "#fbbf24" : "#9a3412" },
    { tag: [tags.standard(tags.name), tags.function(tags.variableName)], color: dark ? "#7dd3fc" : "#075985" },
    { tag: tags.comment, color: dark ? "#a1a1aa" : "#52525b", fontStyle: "italic" },
    { tag: tags.operator, color: dark ? "#e4e4e7" : "#3f3f46" },
    { tag: tags.typeName, color: dark ? "#5eead4" : "#115e59" },
    { tag: [tags.bool, tags.null], color: dark ? "#fda4af" : "#9f1239" },
  ]);
}

export function sqlEditorTheme(dark: boolean) {
  return [
    syntaxHighlighting(sqlHighlightStyle(dark)),
    EditorView.theme({
      "&": { backgroundColor: "var(--surface)", color: "var(--foreground)", fontSize: "12px" },
      ".cm-content": { fontFamily: "ui-monospace, monospace", minHeight: "90px" },
      ".cm-gutters": { backgroundColor: "var(--surface)", color: "var(--muted)", border: "none" },
      ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--foreground)" },
      ".cm-activeLine, .cm-activeLineGutter": { backgroundColor: dark ? "#ffffff08" : "#00000004" },
      "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection": {
        backgroundColor: dark ? "#34343b" : "#d9e2f2",
      },
      ".cm-matchingBracket": { outline: "1px solid var(--border-strong)", color: "inherit" },
    }, { dark }),
  ];
}
