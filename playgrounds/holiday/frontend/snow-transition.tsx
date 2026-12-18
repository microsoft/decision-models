"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type MouseEvent, type ReactNode } from "react";
import { Snowflake } from "lucide-react";

export const SNOW_KEY = "holiday:snow";
const FLURRY_MS = 560;

// A few fine flakes, deterministic so server and client agree.
const rand = (index: number, seed: number) => Math.abs((Math.sin(index * 127.1 + seed * 311.7) * 43758.5453) % 1);
const FLAKES = Array.from({ length: 26 }, (_, index) => ({
  left: `${(rand(index, 1) * 100).toFixed(1)}%`,
  top: `${(rand(index, 2) * 70).toFixed(1)}%`,
  size: 2 + Math.round(rand(index, 3) * 2),
  delay: `${(rand(index, 4) * 0.4).toFixed(2)}s`,
  drift: `${Math.round((rand(index, 5) - 0.5) * 40)}px`,
}));

/**
 * Full-screen transition layer. `cover` grows a circle from the click point over the hub;
 * `clear` lifts it off the demo. A single snowflake turns in the centre; fine flakes drift.
 */
export function SnowOverlay({ mode, origin }: { mode: "cover" | "clear"; origin?: { x: number; y: number } }) {
  return (
    <div className="holiday-snow-overlay" data-mode={mode} aria-hidden="true"
      style={origin ? { ["--x" as string]: `${origin.x}px`, ["--y" as string]: `${origin.y}px` } : undefined}>
      {FLAKES.map((flake, index) => (
        <i key={index} style={{ left: flake.left, top: flake.top, width: flake.size, height: flake.size, animationDelay: flake.delay, ["--drift" as string]: flake.drift }} />
      ))}
      <Snowflake className="holiday-snow-mark" size={30} strokeWidth={1.4} />
    </div>
  );
}

/** Hub card link: grows the snow layer from the click, then opens the demo, which lifts it away. */
export function SnowLink({ href, className, children, ...rest }: { href: string; className?: string; children: ReactNode; "data-demo"?: string }) {
  const router = useRouter();
  const [origin, setOrigin] = useState<{ x: number; y: number } | null>(null);
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    event.preventDefault();
    try { sessionStorage.setItem(SNOW_KEY, "1"); } catch { /* Animation is optional. */ }
    router.prefetch(href);
    setOrigin({ x: event.clientX, y: event.clientY });
    setTimeout(() => router.push(href), FLURRY_MS);
  };
  return (
    <>
      <Link href={href} className={className} onClick={onClick} {...rest}>{children}</Link>
      {origin && <SnowOverlay mode="cover" origin={origin} />}
    </>
  );
}
