import { useId } from "react";

type Node = { x: number; y: number; w: number; h: number; label: string; detail?: string[]; tag?: string; kind?: "md1" | "code" | "loop" | "io" };

const checks: Node[] = [
  { x: 262, y: 104, w: 196, h: 108, kind: "code", tag: "CODE", label: "Code tests", detail: ["Rules, numbers, layout,", "state"] },
  { x: 474, y: 104, w: 196, h: 108, kind: "md1", tag: "MD1 · CHECK", label: "MD1 checks", detail: ["Looks finished? Readable?", "Art at the bar?"] },
  { x: 262, y: 224, w: 196, h: 108, kind: "md1", tag: "MD1 · QUIZ", label: "MD1 quizzes", detail: ["Can a reader get the", "facts from the screen?"] },
  { x: 474, y: 224, w: 196, h: 108, kind: "md1", tag: "MD1 · JOURNEY", label: "MD1 journeys", detail: ["Can a user reach the", "goal from the screen?"] },
];

const loop: Node[] = [
  { x: 808, y: 110, w: 226, h: 74, kind: "loop", label: "Change the app", detail: ["Builder edits code"] },
  { x: 808, y: 210, w: 226, h: 74, kind: "loop", label: "Run the frozen suite", detail: ["Code ms · MD1 < 1 s, cached"] },
  { x: 808, y: 310, w: 226, h: 74, kind: "loop", label: "Read the failures", detail: ["MD1 says how it failed"] },
];

function Box({ n }: { n: Node }) {
  const top = n.tag ? 52 : 32;
  return (
    <g className={`sf-node sf-node-${n.kind ?? "plain"}`} transform={`translate(${n.x} ${n.y})`}>
      <rect width={n.w} height={n.h} rx="8" />
      {n.tag && <text className="sf-tag" x="14" y="26">{n.tag}</text>}
      <text className="sf-label" x="14" y={top}>{n.label}</text>
      {n.detail?.map((line, i) => <text key={line} className="sf-detail" x="14" y={top + 22 + i * 19}>{line}</text>)}
    </g>
  );
}

/** The software factory, with the Decision-Driven Development skill as phase 1. Scales with its container. */
export function FactoryDiagram() {
  const id = useId();
  return (
    <figure className="sf-diagram">
      <div className="sf-diagram-scroll" tabIndex={0} role="group" aria-label="Software factory diagram; scroll horizontally on small screens">
        <svg viewBox="0 0 1240 440" preserveAspectRatio="xMidYMid meet" role="img" aria-labelledby={`${id}-t`} aria-describedby={`${id}-d`}>
          <title id={`${id}-t`}>Software factory with Decision-Driven Development</title>
          <desc id={`${id}-d`}>A plan enters phase 1, where the Decision-Driven Development skill writes code tests, MD1 checks, MD1 quizzes and MD1 journeys, and calibrates every MD1 check on good, bad and near-miss examples. The suite is frozen. In phase 2 an agent changes the app, runs the frozen suite and reads the failures, repeating until the suite passes. The result is a tested app.</desc>
          <defs>
            <marker id={`${id}-a`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M1 1L9 5L1 9" fill="none" stroke="var(--sf-ink)" strokeWidth="1.5" /></marker>
          </defs>

          {/* Phase containers */}
          <g className="sf-phase sf-phase-skill"><rect x="238" y="20" width="456" height="404" rx="14" /></g>
          <text className="sf-phase-kicker" x="262" y="52">PHASE 1 · WRITE THE TESTS</text>
          <text className="sf-phase-title" x="262" y="84">Decision-Driven Development</text>
          <g className="sf-phase sf-phase-loop"><rect x="784" y="20" width="274" height="404" rx="14" /></g>
          <text className="sf-phase-kicker" x="808" y="52">PHASE 2 · BUILD</text>
          <text className="sf-phase-title" x="808" y="80">Hill climb until green</text>

          {/* Flow */}
          <g className="sf-flow" markerEnd={`url(#${id}-a)`}>
            <path d="M190 222H238" />
            <path d="M694 222H784" />
            <path d="M921 184V210" />
            <path d="M921 284V310" />
            <path d="M808 347H794V147H808" />
            <path d="M1058 222H1096" />
          </g>
          <text className="sf-edge" x="739" y="208" textAnchor="middle">frozen</text>
          <text className="sf-edge sf-edge-loop" x="921" y="408" textAnchor="middle">↻ repeat until green</text>

          {/* Plan and output */}
          <Box n={{ x: 20, y: 160, w: 170, h: 124, kind: "io", tag: "INPUT", label: "Plan", detail: ["Plain text: the app", "and what good means"] }} />
          <Box n={{ x: 1096, y: 160, w: 128, h: 124, kind: "io", tag: "OUTPUT", label: "Tested app", detail: ["Works, looks", "and reads right"] }} />

          {checks.map((n) => <Box key={n.label} n={n} />)}
          {loop.map((n) => <Box key={n.label} n={n} />)}

          {/* Calibration */}
          <g className="sf-calib" transform="translate(262 346)">
            <rect width="408" height="62" rx="8" />
            <text className="sf-label" x="14" y="26">Calibrate every MD1 check</text>
            <g className="sf-chip sf-chip-good" transform="translate(14 36)"><rect width="52" height="20" rx="4" /><text x="26" y="14" textAnchor="middle">good</text></g>
            <g className="sf-chip sf-chip-bad" transform="translate(72 36)"><rect width="44" height="20" rx="4" /><text x="22" y="14" textAnchor="middle">bad</text></g>
            <g className="sf-chip sf-chip-near" transform="translate(122 36)"><rect width="80" height="20" rx="4" /><text x="40" y="14" textAnchor="middle">near miss</text></g>
            <text className="sf-detail" x="212" y="50">must land on the right side</text>
          </g>
        </svg>
      </div>
      <figcaption>The skill writes and calibrates the tests; the builder climbs against them until they all pass.</figcaption>
    </figure>
  );
}
