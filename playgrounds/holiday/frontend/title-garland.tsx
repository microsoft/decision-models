"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

interface Leaf { x: number; y: number; angle: number; tone: number }
interface Shape { width: number; height: number; vine: string; leaves: Leaf[]; berries: { x: number; y: number }[]; bow: { x: number; y: number } }

const PAD = 26;
const LEAF_EVERY = 15;
const BERRIES_EVERY = 9; // leaves between berry clusters

/** A rounded rectangle starting at the bottom centre (so both halves mirror around the bow). */
function outline(width: number, height: number, radius: number) {
  const r = Math.min(radius, height / 2, width / 2);
  return `M ${width / 2} ${height} H ${r} A ${r} ${r} 0 0 1 0 ${height - r} V ${r} A ${r} ${r} 0 0 1 ${r} 0 H ${width - r} A ${r} ${r} 0 0 1 ${width} ${r} V ${height - r} A ${r} ${r} 0 0 1 ${width - r} ${height} Z`;
}

/** An elegant evergreen garland: one thin vine, evenly spaced leaves, lime berries, and a bow. */
export function TitleGarland({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [shape, setShape] = useState<Shape | null>(null);
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const draw = () => {
      const width = element.offsetWidth + PAD * 2, height = element.offsetHeight + PAD * 2;
      const inset = 14, w = width - inset * 2, h = height - inset * 2;
      const vine = outline(w, h, 40);
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", vine);
      const length = path.getTotalLength();
      // Leave a gap behind the bow at the bottom centre.
      const gap = 34, count = Math.floor((length - gap * 2) / LEAF_EVERY);
      const leaves: Leaf[] = [], berries: Shape["berries"] = [];
      for (let index = 0; index <= count; index++) {
        const at = gap + index * ((length - gap * 2) / count);
        const p = path.getPointAtLength(at), q = path.getPointAtLength(Math.min(length, at + 1));
        const tangent = Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI;
        const side = index % 2 ? 1 : -1;
        leaves.push({ x: p.x + inset, y: p.y + inset, angle: tangent + side * 38, tone: index % 3 === 0 ? 1 : 0 });
        if (index % BERRIES_EVERY === Math.floor(BERRIES_EVERY / 2)) berries.push({ x: p.x + inset, y: p.y + inset });
      }
      setShape({ width, height, vine, leaves, berries, bow: { x: width / 2, y: height - inset } });
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="holiday-title-garland">
      {shape && (
        <svg className="holiday-title-garland-art" width={shape.width} height={shape.height} viewBox={`0 0 ${shape.width} ${shape.height}`} aria-hidden="true">
          <path className="holiday-garland-vine" d={shape.vine} transform="translate(14 14)" />
          {shape.leaves.map((leaf, index) => (
            <path key={index} className="holiday-garland-leaf" data-tone={leaf.tone}
              transform={`translate(${leaf.x.toFixed(1)} ${leaf.y.toFixed(1)}) rotate(${leaf.angle.toFixed(1)})`} d="M0 0 Q 8 -4.6 16 0 Q 8 4.6 0 0 Z" />
          ))}
          {shape.berries.map((berry, index) => (
            <g key={index} className="holiday-garland-berries" transform={`translate(${berry.x.toFixed(1)} ${berry.y.toFixed(1)})`}>
              <circle cx={-2.6} cy={-1.2} r={2.6} /><circle cx={2.6} cy={-1.2} r={2.6} /><circle cx={0} cy={2.4} r={2.6} />
            </g>
          ))}
          <g className="holiday-garland-bow" transform={`translate(${shape.bow.x} ${shape.bow.y})`}>
            <path d="M0 0 C -9 -10 -21 -8 -18 0 C -21 8 -9 10 0 0 Z M0 0 C 9 -10 21 -8 18 0 C 21 8 9 10 0 0 Z" />
            <path d="M-1.5 2 L-8 16 L-3.5 13.5 L-1 17 Z M1.5 2 L8 16 L3.5 13.5 L1 17 Z" />
            <circle r={3.5} />
          </g>
        </svg>
      )}
      <div ref={box} className="holiday-title-garland-content">{children}</div>
    </div>
  );
}
