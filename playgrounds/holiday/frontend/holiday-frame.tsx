import type { ReactNode } from "react";
import { Snowflake } from "lucide-react";
import { DemoCaret, DemoEnter } from "./demo-switch";
import { holidayDemos, type HolidayDemo } from "./demos";
import { Snowfall } from "./snowfall";
import { HolidayNav } from "./holiday-nav";

/** Playground-style pane heading: icon chip, title, optional count, and actions. */
export function PaneHeading({ id, icon, title, count, children }: {
  id: string; icon: ReactNode; title: string; count?: ReactNode; children?: ReactNode;
}) {
  return (
    <div className="playground-pane-heading">
      <div className="playground-pane-title">
        <span className="playground-pane-icon" aria-hidden="true">{icon}</span>
        <h2 id={id}>{title}</h2>
        {count !== undefined && <span className="playground-count">{count}</span>}
      </div>
      {children && <div className="playground-pane-actions">{children}</div>}
    </div>
  );
}

/** Shared page frame for every holiday mini demo. `share` hides site chrome for filming. */
export function HolidayFrame({ demo, share, children }: { demo: HolidayDemo; share: boolean; children: ReactNode }) {
  const index = holidayDemos.findIndex(item => item.slug === demo.slug);
  const previous = holidayDemos[(index - 1 + holidayDemos.length) % holidayDemos.length];
  const next = holidayDemos[(index + 1) % holidayDemos.length];
  const href = (item: HolidayDemo) => `/demos/holiday/${item.slug}${share ? "?share=1" : ""}`;
  return (
    <div id="main" className={`holiday-page${share ? " holiday-share" : ""}`} data-demo={demo.slug}>
      <DemoEnter />
      <Snowfall />
      <HolidayNav demo={demo} titleId={`${demo.slug}-title`} share={share} />
      <div className="holiday-inner page-shell">
        <header className="holiday-head holiday-head-compact holiday-title">
          <span className="holiday-ornament" aria-hidden="true"><span className="holiday-ornament-cap" />{demo.emoji}</span>
          <div className="holiday-head-title">
            <span className="holiday-eyebrow"><Snowflake size={11} aria-hidden="true" /> {demo.kicker} <Snowflake size={11} aria-hidden="true" /></span>
            <div className="holiday-title-row">
              <DemoCaret href={href(previous)} direction="prev" label={previous.title} />
              <h1 id={`${demo.slug}-title`}>{demo.title}</h1>
              <DemoCaret href={href(next)} direction="next" label={next.title} />
            </div>
            <span className="holiday-garland" aria-hidden="true">{Array.from({ length: 9 }, (_, index) => <i key={index} />)}</span>
            <p>{demo.hook}</p>
          </div>
        </header>
        {children}
        {share && <footer className="holiday-share-footer"><span className="wordmark-mini">M1</span> Microsoft-Decision-1 · Holiday Playground</footer>}
      </div>
    </div>
  );
}
