"use client";

import { Group, Panel, Separator } from "react-resizable-panels";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { ReactNode } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { quickstartUrl, sourceUrl, demos } from "@/lib/demos";
import { usePathname } from "next/navigation";
import { DemoNavigation, DemoStepper } from "./demo-navigation";
import { primaryModelName } from "@/lib/model-branding";
import "./playground.css";

export function Playground({
  title, subtitle, toolbar, status, children, className = "", label, releaseStage = "GA",
}: {
  title: string; subtitle?: string; toolbar?: ReactNode;
  status: ReactNode; children: ReactNode; className?: string; label: string;
  releaseStage?: "GA" | "Preview";
}) {
  const pathname = usePathname();
  const demo = demos.find(demo => demo.href === pathname);
  return (
    <div className={`demo-playground ${className}`}>
      <header className="playground-toolbar">
        <div className="playground-brand">
          <DemoNavigation />
          <h1 title={subtitle}><Link href="/" title={`${primaryModelName} home`} className="playground-model-link"><span className="playground-model-mark" aria-hidden="true">M1</span>{primaryModelName}</Link>{" "}<span className="playground-title-divider">/</span>{" "}<span>{title}</span></h1>
        </div>
        {toolbar && <div className="playground-controls">{toolbar}</div>}
        <nav className="playground-navigation" aria-label="Main navigation">
          <span className="playground-release-badge" data-stage={releaseStage}
            aria-label={`Feature status: ${releaseStage}`} title={releaseStage === "GA" ? "Generally available" : "Preview feature"}>
            {releaseStage}
          </span>
          <DemoStepper />
          <Link href="/demos" className="playground-demo-link">Demos <ArrowUpRight size={13} aria-hidden="true" /></Link>
          <ThemeToggle />
          {demo && <a href={sourceUrl(demo.id)} className="playground-demo-link">Source</a>}
          <a href={quickstartUrl} className="playground-demo-link">Setup</a>
          <span className="local-notice">Local · your Foundry resource</span>
        </nav>
      </header>
      <main id="main" className="playground-content">
        <section className="playground-workspace" aria-label={label}>{children}</section>
      </main>
      <div className="playground-statusbar">{status}</div>
    </div>
  );
}

export function PlaygroundPanels({ left, center, right, rightLabel, leftLabel = "Typed Questions" }: {
  left: ReactNode; center: ReactNode; leftLabel?: string;
} & ({ right: ReactNode; rightLabel: string } | { right?: never; rightLabel?: never })) {
  const hasRight = right !== undefined;
  return (
    <Group className="playground-panels" orientation="horizontal">
      <Panel id="system-one-spec" defaultSize={hasRight ? "27%" : "30%"} minSize="260px" className="playground-panel">{left}</Panel>
      <Separator className="playground-resize" aria-label={`Resize ${leftLabel}`}><span /></Separator>
      <Panel id="playground-comparison" defaultSize={hasRight ? "49%" : "70%"} minSize="360px" className="playground-panel">{center}</Panel>
      {hasRight && <>
        <Separator className="playground-resize" aria-label={`Resize ${rightLabel}`}><span /></Separator>
        <Panel id="playground-configuration" defaultSize="24%" minSize="240px" className="playground-panel">{right}</Panel>
      </>}
    </Group>
  );
}

export function PlaygroundPaneHeader({ id, title, icon, status, actions }: {
  id: string; title: string; icon: ReactNode; status?: ReactNode; actions?: ReactNode;
}) {
  return (
    <div className="playground-pane-heading">
      <div className="playground-pane-title"><span className="playground-pane-icon" aria-hidden="true">{icon}</span><h2 id={id}>{title}</h2></div>
      <div className="playground-pane-actions">{status}{actions}</div>
    </div>
  );
}
