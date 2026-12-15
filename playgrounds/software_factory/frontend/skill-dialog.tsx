"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { ArrowUpRight, Check, Copy, FileCode2, X, type LucideIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import "./skill-dialog.css";

export type SkillDialogProps = {
  skill: string;
  name: string;
  path: string;
  tagline: ReactNode;
  description: string;
  icon: LucideIcon;
  badges: ReactNode;
  /** Replaces the default preview card with a custom trigger element. */
  trigger?: ReactNode;
};

export function SkillDialog({ skill, name, path, tagline, description, icon: Icon, badges, trigger }: SkillDialogProps) {
  const [copyState, setCopyState] = useState<"idle" | "copying" | "copied" | "failed">("idle");
  const lineCount = skill.split("\n").length;
  async function copy() {
    setCopyState("copying");
    try {
      await navigator.clipboard.writeText(skill);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
  }
  return (
    <Dialog.Root onOpenChange={() => setCopyState("idle")}>
      <Dialog.Trigger asChild>
        {trigger ?? <button className="alignment-skill-card" aria-label={`Read & copy the ${name} skill`}>
          <span className="alignment-skill-card-chrome" aria-hidden="true"><span><FileCode2 size={14} /> SKILL.md</span><span>AGENT SKILL</span></span>
          <span className="alignment-skill-card-body" aria-hidden="true">
            <span className="alignment-skill-emblem"><Icon size={26} /></span>
            <span className="alignment-skill-card-name">{name}</span>
            <span className="alignment-skill-card-description">{tagline}</span>
            <span className="alignment-skill-card-types">{badges}</span>
          </span>
          <span className="alignment-skill-card-cta" aria-hidden="true"><span>Read &amp; copy the skill</span><ArrowUpRight size={16} /></span>
        </button>}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="decision-landing alignment-skill-dialog">
          <div className="alignment-skill-heading">
            <div className="alignment-skill-heading-copy">
              <span className="alignment-skill-kicker"><Icon size={14} aria-hidden="true" /> REPOSITORY / AGENT SKILL</span>
              <Dialog.Title>{name} skill</Dialog.Title>
              <Dialog.Description>{description}</Dialog.Description>
            </div>
            <div className="alignment-skill-actions">
              <button className="landing-action landing-action-primary" onClick={() => void copy()} disabled={copyState === "copying"}>{copyState === "copied" ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}{copyState === "copying" ? "Copying..." : copyState === "copied" ? "Copied" : "Copy skill"}</button>
              <Dialog.Close asChild><button className="icon-button" aria-label={`Close ${name} skill`}><X size={18} aria-hidden="true" /></button></Dialog.Close>
            </div>
          </div>
          <div className="alignment-skill-source">
            <div className="alignment-skill-filebar">
              <span className="alignment-skill-file"><FileCode2 size={14} aria-hidden="true" /> SKILL.md</span>
              <span className="alignment-skill-source-meta">Markdown <span aria-hidden="true">/</span> {lineCount} lines</span>
            </div>
            <textarea className="alignment-skill-text" aria-label={`${name} skill content`} value={skill} readOnly spellCheck={false} />
          </div>
          <div className="alignment-skill-footer">
            <span className="alignment-skill-path"><FileCode2 size={12} aria-hidden="true" /><code>{path}</code></span>
            {copyState === "idle" && <span>Full source, including frontmatter</span>}
            {copyState === "copied" && <span role="status">Full skill copied to clipboard.</span>}
            {copyState === "failed" && <span role="alert">Could not copy. Select the skill text and copy it manually.</span>}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
