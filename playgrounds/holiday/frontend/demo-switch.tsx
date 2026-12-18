"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useState, type MouseEvent } from "react";
import { SNOW_KEY, SnowOverlay } from "./snow-transition";
import { ChevronLeft, ChevronRight } from "lucide-react";

const KEY = "holiday:switch";
const LEAVE_MS = 200;

/** Subtle caret that slides the current demo out before navigating to the neighbour. */
export function DemoCaret({ href, direction, label }: { href: string; direction: "prev" | "next"; label: string }) {
  const router = useRouter();
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    const page = event.currentTarget.closest<HTMLElement>(".holiday-page");
    try { sessionStorage.setItem(KEY, direction); } catch { /* Animation is optional. */ }
    if (!page || matchMedia("(prefers-reduced-motion: reduce)").matches) return router.push(href);
    page.dataset.leave = direction;
    router.prefetch(href);
    setTimeout(() => router.push(href), LEAVE_MS);
  };
  const Icon = direction === "prev" ? ChevronLeft : ChevronRight;
  return (
    <Link href={href} onClick={onClick} className="holiday-title-caret" data-direction={direction}
      aria-label={`${direction === "prev" ? "Previous" : "Next"} demo: ${label}`}>
      <Icon size={22} strokeWidth={1.6} aria-hidden="true" />
      <span className="holiday-title-caret-label" aria-hidden="true">{label}</span>
    </Link>
  );
}

/** Plays the matching entrance: a slide after a caret, or the snow clearing after a hub card. */
export function DemoEnter() {
  const [snow, setSnow] = useState(false);
  useLayoutEffect(() => {
    let fromHub = false;
    try { fromHub = sessionStorage.getItem(SNOW_KEY) === "1"; sessionStorage.removeItem(SNOW_KEY); } catch { /* ignore */ }
    if (fromHub) {
      setSnow(true);
      setTimeout(() => setSnow(false), 900);
    }
  }, []);
  useLayoutEffect(() => {
    let direction: string | null = null;
    try { direction = sessionStorage.getItem(KEY); sessionStorage.removeItem(KEY); } catch { /* ignore */ }
    const page = document.querySelector<HTMLElement>(".holiday-page");
    if (!direction || !page) return;
    page.dataset.enter = direction;
    // Not cancelled on cleanup: StrictMode re-runs this effect after the key is consumed.
    setTimeout(() => delete page.dataset.enter, 700);
  }, []);
  return snow ? <SnowOverlay mode="clear" /> : null;
}
