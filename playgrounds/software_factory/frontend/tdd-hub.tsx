import Link from "next/link";
import { ArrowRight, Bot, ClipboardCheck, Code2, FileText, Gauge, Lock, PackageCheck, ScanEye } from "lucide-react";
import type { SubdemoData } from "./types";
import { FactoryDiagram } from "./factory-diagram";
import { Scorecard } from "./scorecard";
import { TddSkillDialog } from "./tdd-skill-dialog";

/** Prefer an in-use shot over the title screen for the card preview. */
const PREVIEW = ["battle", "meadow", "overview", "highlight"];

export function TddHub({ subdemos, skill }: { subdemos: SubdemoData[]; skill: string }) {
  return (
    <div className="tdd-page page-shell">
      <section className="tdd-hero" aria-labelledby="tdd-title">
        <div>
          <span className="tdd-kicker"><PackageCheck size={14} aria-hidden="true" /> Software factory</span>
          <h1 id="tdd-title">Plans in. Tested apps out.</h1>
          <p>Coding agents turn the same plan into an app twice, once with each way of testing.</p>
          <div className="tdd-define" role="note" aria-label="Definition">
            <span className="tdd-define-term">Decision-Driven Development</span>
            <span className="tdd-define-pron">noun</span>
            <p>Test-driven development that also tests what code can&apos;t, like how a screen looks or reads, using fast, consistent MD1 decisions.</p>
            <dl className="tdd-define-compare" aria-label="How each kind of check compares">
              <div><dt><Code2 size={13} aria-hidden="true" /> Code tests</dt><dd>Fast and exact, but blind to looks and meaning</dd></div>
              <div><dt><Bot size={13} aria-hidden="true" /> Large-model checks</dt><dd>See anything, but slow, costly and inconsistent</dd></div>
              <div data-highlight><dt><ScanEye size={13} aria-hidden="true" /> MD1 decisions</dt><dd>See looks and meaning, under a second, consistent</dd></div>
            </dl>
          </div>
        </div>
        <TddSkillDialog skill={skill} />
      </section>

      <section aria-labelledby="subdemos-title" id="apps">
        <div className="tdd-section-bar">
          <h2 id="subdemos-title" className="tdd-section-title">Apps from the factory</h2>
          <span className="tdd-hint">Each plan built twice: <span className="tdd-lane-dot tdd-lane-dot-baseline" /> code tests + agent checks, <span className="tdd-lane-dot tdd-lane-dot-md1" /> code tests + MD1 checks.</span>
        </div>
        <div className="tdd-cards">
          {subdemos.map((s) => {
            const shots = s.lanes.md1?.shots.filter((shot) => shot.viewport.startsWith("1280")) ?? [];
            const preview = shots.find((shot) => PREVIEW.includes(shot.name)) ?? shots[0];
            return (
              <article key={s.slug} className="tdd-card">
                <Link href={`/demos/software-factory/${s.slug}`} className="tdd-card-link">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {preview ? <img src={preview.src} alt={`${s.title}, built with Decision-Driven Development`} /> : <span className="tdd-card-placeholder"><Gauge size={28} aria-hidden="true" /></span>}
                  <span className="tdd-kicker">{s.kind}</span>
                  <h3>{s.title} <ArrowRight size={16} aria-hidden="true" /></h3>
                  <p>{s.tagline}</p>
                </Link>
                {s.lanes.md1 && s.lanes.baseline ? <Scorecard subdemo={s} compact /> : <p className="tdd-hint">Lanes not published yet.</p>}
              </article>
            );
          })}
        </div>
      </section>

      <section className="tdd-factory" aria-labelledby="factory-title">
        <div className="tdd-section-bar">
          <h2 id="factory-title" className="tdd-section-title">Inside the factory</h2>
          <span className="tdd-hint">The Decision-Driven Development skill drives phase 1; phase 2 climbs against what it wrote.</span>
        </div>
        <FactoryDiagram />
      </section>

      <section className="tdd-method" aria-labelledby="method-title">
        <h2 id="method-title" className="tdd-section-title">Methodology</h2>
        <ol>
          <li><b><FileText size={14} aria-hidden="true" /> Same plan</b><span>One free-form plan per app, given to both factories unchanged.</span></li>
          <li><b><Code2 size={14} aria-hidden="true" /> Real skills</b><span>Each factory&apos;s tests are written by its own skill, never hand-written: code tests plus agent journeys, or Decision-Driven Development.</span></li>
          <li><b><Lock size={14} aria-hidden="true" /> Frozen tests</b><span>Tests are hashed and read-only before the build starts. Any change invalidates the run.</span></li>
          <li><b><Bot size={14} aria-hidden="true" /> Fresh builder</b><span>A new agent session builds each app; both builds start at the same moment, on the same machine.</span></li>
          <li><b><ClipboardCheck size={14} aria-hidden="true" /> Independent review</b><span>A hidden acceptance suite neither factory saw, and blind Claude Opus 5.5 judges in both orders.</span></li>
        </ol>
      </section>
    </div>
  );
}
