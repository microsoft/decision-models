import { ArrowRight, ArrowUpRight, Code2, Snowflake } from "lucide-react";
import { holidayDemos, holidaySourceUrl } from "./demos";
import { HolidayNav } from "./holiday-nav";
import { Snowfall } from "./snowfall";
import { SnowLink } from "./snow-transition";
import { TitleGarland } from "./title-garland";

export function HolidayHub({ share = false }: { share?: boolean }) {
  return (
    <div id="main" className={`holiday-page holiday-hub${share ? " holiday-share" : ""}`}>
      <HolidayNav share={share} />
      <Snowfall />
      <div className="holiday-inner page-shell">
        <header className="holiday-head holiday-hero">
          <span className="holiday-eyebrow"><Snowflake size={11} aria-hidden="true" /> Holiday Playground <Snowflake size={11} aria-hidden="true" /></span>
          <TitleGarland><h1>Decisions for the most <span>indecisive</span> time of year.</h1></TitleGarland>
          <p>Four small demos. In each one, Microsoft-Decision-1 answers many typed questions, and ordinary code turns the answers into a plan.</p>
          {!share && <a href={holidaySourceUrl()} className="holiday-source-link"><Code2 size={14} aria-hidden="true" /> View source</a>}
        </header>
        <section aria-labelledby="holiday-demos-title">
          <div className="section-heading">
            <h2 id="holiday-demos-title">Mini demos <span className="count">{holidayDemos.length}</span></h2>
            <span>Each one asks MD1 live, so you see its real latency</span>
          </div>
          <div className="demo-grid holiday-demo-grid">
            {holidayDemos.map((demo, index) => (
              <SnowLink key={demo.slug} href={`/demos/holiday/${demo.slug}${share ? "?share=1" : ""}`} className="demo-card holiday-card" data-demo={demo.slug}>
                <span className="demo-preview holiday-card-art" aria-hidden="true">
                  <span className="preview-badge"><span className="status-dot" /> 0{index + 1} · {demo.kicker.toUpperCase()}</span>
                  <span className="holiday-card-emoji">{demo.emoji}</span>
                  <ArrowUpRight className="preview-corner" size={16} />
                </span>
                <span className="demo-card-body">
                  <h3>{demo.title} <ArrowRight size={16} aria-hidden="true" /></h3>
                  <p>{demo.hook}</p>
                  <span className="tag-list"><span>MD1: {demo.md1}</span></span>
                </span>
              </SnowLink>
            ))}
          </div>
        </section>
        {share && <footer className="holiday-share-footer"><span className="wordmark-mini">M1</span> Microsoft-Decision-1 · Holiday Playground</footer>}
      </div>
    </div>
  );
}
