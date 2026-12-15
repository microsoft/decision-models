"use client";

import { ExternalLink, Monitor, RotateCw, Smartphone } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export type Viewport = "desktop" | "mobile";
const sizes: Record<Viewport, { width: number; height: number }> = { desktop: { width: 1280, height: 800 }, mobile: { width: 390, height: 844 } };

export function ViewportToggle({ value, onChange }: { value: Viewport; onChange: (v: Viewport) => void }) {
  return (
    <div className="tdd-segmented" role="group" aria-label="Viewport">
      <button type="button" aria-pressed={value === "desktop"} onClick={() => onChange("desktop")}><Monitor size={13} aria-hidden="true" /> Desktop</button>
      <button type="button" aria-pressed={value === "mobile"} onClick={() => onChange("mobile")}><Smartphone size={13} aria-hidden="true" /> Mobile</button>
    </div>
  );
}

/**
 * A generated app in a sandboxed iframe at a fixed device size, scaled to fit its column.
 * No allow-same-origin: the app cannot reach this site's cookies, storage, or DOM.
 */
export function AppFrame({ src, title, viewport, label }: { src: string; title: string; viewport: Viewport; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [nonce, setNonce] = useState(0);
  const size = sizes[viewport];
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const update = () => setScale(Math.min(1, element.clientWidth / size.width, viewport === "mobile" ? 640 / size.height : 1));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [size.width, size.height, viewport]);
  return (
    <figure className="tdd-frame">
      <figcaption>
        <span className="tdd-frame-label">{label}</span>
        <span className="tdd-frame-actions">
          <button type="button" className="icon-button" aria-label={`Reload ${label}`} onClick={() => setNonce((n) => n + 1)}><RotateCw size={14} aria-hidden="true" /></button>
          <a className="icon-button" href={src} target="_blank" rel="noopener noreferrer" aria-label={`Open ${label} in a new tab`}><ExternalLink size={14} aria-hidden="true" /></a>
        </span>
      </figcaption>
      <div ref={box} className="tdd-frame-box" style={{ height: size.height * scale }}>
        <iframe
          key={`${src}-${viewport}-${nonce}`}
          src={src}
          title={title}
          sandbox="allow-scripts allow-pointer-lock"
          allow="fullscreen"
          referrerPolicy="no-referrer"
          style={{ width: size.width, height: size.height, transform: `scale(${scale})` }}
        />
      </div>
    </figure>
  );
}
