// Deterministic Playwright captures for MD1 checks.
import type { Locator, Page } from "@playwright/test";

const FREEZE_CSS = `*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition:none!important;caret-color:transparent!important;scroll-behavior:auto!important}`;

/** Screenshot after fonts, network, and animations settle. Keep viewports within 280..1568 px per side. */
export async function stableScreenshot(target: Page | Locator, { freezeCss = true } = {}): Promise<Buffer> {
  const page = "page" in target && typeof target.page === "function" ? (target as Locator).page() : (target as Page);
  await page.waitForLoadState("networkidle").catch(() => undefined);
  await page.evaluate(() => document.fonts?.ready).catch(() => undefined);
  if (freezeCss) await page.addStyleTag({ content: FREEZE_CSS }).catch(() => undefined);
  return target.screenshot({ animations: "disabled", caret: "hide", type: "png" });
}

/**
 * Capture a canvas/WebGL frame sequence. `advance` must move the app deterministically
 * (for example a test hook that steps a fixed number of simulation frames).
 */
export async function frameSequence(page: Page, frames: number, advance: (index: number) => Promise<void>): Promise<Buffer[]> {
  if (frames > 8) throw new Error("MD1 accepts at most 8 images per call.");
  const shots: Buffer[] = [];
  for (let i = 0; i < frames; i++) {
    if (i > 0) await advance(i);
    shots.push(await page.screenshot({ type: "png", animations: "disabled", caret: "hide" }));
  }
  return shots;
}

/** Compact, value-free DOM summary to send as MD1 state next to a screenshot. */
export async function domSummary(page: Page, maxItems = 60) {
  return page.evaluate((limit: number) => {
    const visible = (el: Element) => {
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none";
    };
    const nodes = [...document.querySelectorAll("h1,h2,h3,button,a,[role=button],label,th,figcaption,[aria-label]")].filter(visible);
    return {
      title: document.title,
      viewport: { width: innerWidth, height: innerHeight },
      items: nodes.slice(0, limit).map((el) => ({
        tag: el.tagName.toLowerCase(),
        role: el.getAttribute("role") ?? undefined,
        text: (el.getAttribute("aria-label") ?? el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 80),
      })),
    };
  }, maxItems);
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Smallest rectangle containing every rect (for example all enemies, or a label and its box). */
export function unionRect(rects: Rect[]): Rect {
  if (!rects.length) throw new Error("unionRect needs at least one rect.");
  const x = Math.min(...rects.map((r) => r.x));
  const y = Math.min(...rects.map((r) => r.y));
  const right = Math.max(...rects.map((r) => r.x + r.width));
  const bottom = Math.max(...rects.map((r) => r.y + r.height));
  return { x, y, width: right - x, height: bottom - y };
}

/**
 * Pad a region and grow it around its centre to at least `minSide` per side (MD1 needs 280..1568),
 * keeping it inside the viewport. Use the result as a screenshot clip.
 */
export function fitRegion(rect: Rect, viewport: { width: number; height: number }, { pad = 24, minSide = 320 } = {}): Rect {
  const grow = (start: number, size: number, limit: number) => {
    let a = start - pad;
    let len = size + 2 * pad;
    if (len < minSide) {
      a -= (minSide - len) / 2;
      len = minSide;
    }
    len = Math.min(len, limit);
    a = Math.max(0, Math.min(a, limit - len));
    return [Math.round(a), Math.round(len)];
  };
  const [x, width] = grow(rect.x, rect.width, viewport.width);
  const [y, height] = grow(rect.y, rect.height, viewport.height);
  if (Math.max(width, height) > 1568) throw new Error(`Region ${width}x${height} is larger than MD1 accepts; split it into smaller regions.`);
  return { x, y, width, height };
}

/**
 * Screenshot only a code-computed region (from DOM boxes, state hooks, or a tile-to-pixel mapping),
 * at native resolution. Small details (labels, health bars, icons, controls) stay large for MD1
 * instead of being downscaled with the whole viewport.
 */
export async function regionShot(page: Page, rect: Rect, options: { pad?: number; minSide?: number } = {}): Promise<Buffer> {
  const viewport = page.viewportSize() ?? (await page.evaluate(() => ({ width: innerWidth, height: innerHeight })));
  return page.screenshot({ clip: fitRegion(rect, viewport, options), animations: "disabled", caret: "hide", type: "png" });
}
