"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Code2, Snowflake } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { holidaySourceUrl, type HolidayDemo } from "./demos";

/**
 * Holiday-specific navbar (modelled on the playground toolbar): brand on the left, site controls on the right.
 * When the page title (`titleId`) scrolls under it, the demo's name rises into the centre of the bar and the
 * page is marked `data-stuck` so other sticky elements can follow.
 */
export function HolidayNav({ demo, titleId, share = false }: { demo?: HolidayDemo; titleId?: string; share?: boolean }) {
  const nav = useRef<HTMLElement>(null);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const title = titleId ? document.getElementById(titleId) : null;
    const page = nav.current?.closest<HTMLElement>(".holiday-page");
    if (!title || !page) return;
    const offset = nav.current?.offsetHeight ?? 0;
    const observer = new IntersectionObserver(([entry]) => {
      // Stick as soon as the title starts to slide under the navbar.
      const gone = entry.intersectionRatio < 1 && entry.boundingClientRect.top < offset + 1;
      setStuck(gone);
      page.toggleAttribute("data-stuck", gone);
    }, { rootMargin: `-${offset}px 0px 0px 0px`, threshold: [0, 1] });
    observer.observe(title);
    return () => { observer.disconnect(); page.removeAttribute("data-stuck"); };
  }, [titleId]);
  const query = share ? "?share=1" : "";

  return (
    <header ref={nav} className="holiday-nav" data-stuck={stuck ? "true" : undefined}>
      <div className="holiday-nav-brand">
        {!share && <Link href="/" title="Community Resources" className="playground-model-link"><span className="playground-model-mark" aria-hidden="true">M1</span><span className="holiday-nav-site">Community Resources</span></Link>}
        {!share && <span className="playground-title-divider holiday-nav-model-divider" aria-hidden="true">/</span>}
        <Link href={`/demos/holiday${query}`} className="holiday-nav-home"><Snowflake size={14} aria-hidden="true" />Holiday Playground</Link>
      </div>
      {demo && (
        <span className="holiday-nav-current" aria-hidden={!stuck}>
          <span className="holiday-nav-current-emoji" aria-hidden="true">{demo.emoji}</span>
          <b>{demo.title}</b>
        </span>
      )}
      {!share && (
        <div className="holiday-nav-tools">
          <span className="playground-release-badge" data-stage="Preview" aria-label="Feature status: Preview" title="Preview feature">Preview</span>
          <a href={holidaySourceUrl(demo)} className="holiday-nav-source" title={`Source code for ${demo?.title ?? "the Holiday Playground"}`}>
            <Code2 size={15} aria-hidden="true" /> Source
          </a>
          <ThemeToggle />
        </div>
      )}
    </header>
  );
}
