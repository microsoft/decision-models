// Layout audit: finds what overflows, spills, or collides on the current page, so a failure names the element.
import type { Page } from "@playwright/test";

export type LayoutIssueKind = "clipped-text" | "spills-container" | "off-screen" | "overlap" | "horizontal-scroll";

export interface LayoutIssue {
  kind: LayoutIssueKind;
  /** A readable handle: tag, id or class, and the start of its text. */
  element: string;
  detail: string;
  /** How far it overflows or overlaps, in CSS px. */
  px: number;
}

export interface LayoutAuditOptions {
  /** CSS selector to audit within (default: the whole body). */
  root?: string;
  /** CSS selectors to skip (decorations that are meant to bleed). */
  ignore?: string[];
  /** Overflows at or below this many px are ignored (default 2). */
  tolerance?: number;
}

/**
 * Audit the page as rendered now. Run it at each viewport in a matrix and in the fullest content state.
 * Canvas contents are invisible to it: crop canvas-drawn panels and judge them with MD1 instead.
 */
export async function layoutAudit(page: Page, options: LayoutAuditOptions = {}): Promise<LayoutIssue[]> {
  // Plain JavaScript in a string: bundlers (tsx, esbuild) inject helpers such as __name into functions,
  // which do not exist in the page.
  return page.evaluate(`((root, ignore, tolerance) => {
    const issues = [];
    const scope = (root ? document.querySelector(root) : document.body) ?? document.body;
    const skip = (el) => ignore.some((sel) => el.closest(sel));
    const name = (el) => {
      const id = el.id ? \`#\${el.id}\` : "";
      const cls = typeof el.className === "string" && el.className.trim() ? \`.\${el.className.trim().split(/\s+/).slice(0, 2).join(".")}\` : "";
      const text = (el.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
      return \`\${el.tagName.toLowerCase()}\${id}\${cls}\${text ? \` "\${text}"\` : ""}\`;
    };
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none" && Number(cs.opacity) > 0;
    };
    const hasOwnText = (el) => [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? "").trim());
    const interactive = (el) => el.matches("button, a[href], input, select, textarea, [role=button], [role=tab], [role=link]");
    // A "box" is something a reader sees as a container: it has a background, a border, or clips its content.
    const isBox = (el) => {
      const cs = getComputedStyle(el);
      const bg = cs.backgroundColor !== "rgba(0, 0, 0, 0)" && cs.backgroundColor !== "transparent";
      const border = ["Top", "Right", "Bottom", "Left"].some((s) => parseFloat(cs[\`border\${s}Width\`]) > 0 && cs[\`border\${s}Style\`] !== "none");
      return bg || border || cs.backgroundImage !== "none" || cs.overflow !== "visible";
    };
    const els = [...scope.querySelectorAll("*")].filter((el) => !skip(el) && visible(el) && !el.closest("svg, canvas") && el.tagName !== "SCRIPT" && el.tagName !== "STYLE");

    const doc = document.documentElement;
    if (doc.scrollWidth > innerWidth + tolerance) issues.push({ kind: "horizontal-scroll", element: "page", detail: \`page is \${doc.scrollWidth}px wide in a \${innerWidth}px viewport\`, px: doc.scrollWidth - innerWidth });
    const pageScrolls = doc.scrollHeight > innerHeight + tolerance && getComputedStyle(document.body).overflowY !== "hidden" && getComputedStyle(doc).overflowY !== "hidden";

    // The rendered extent of an element's own text, which can run past its box when it does not wrap.
    const extent = (el) => {
      const r = el.getBoundingClientRect();
      let { left, right, top, bottom } = r;
      for (const n of el.childNodes) {
        if (n.nodeType !== Node.TEXT_NODE || !(n.textContent ?? "").trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(n);
        const t = range.getBoundingClientRect();
        left = Math.min(left, t.left); right = Math.max(right, t.right); top = Math.min(top, t.top); bottom = Math.max(bottom, t.bottom);
      }
      return { left, right, top, bottom };
    };
    for (const el of els) {
      const r = getComputedStyle(el).overflow === "visible" ? extent(el) : el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      // Text cut off by its own box (overflow hidden/clip/auto or ellipsis).
      if (hasOwnText(el) && cs.overflow !== "visible") {
        const dx = el.scrollWidth - el.clientWidth, dy = el.scrollHeight - el.clientHeight;
        if (dx > tolerance || dy > tolerance) issues.push({ kind: "clipped-text", element: name(el), detail: \`content is \${Math.max(dx, dy)}px larger than its \${dx > tolerance ? "width" : "height"}\`, px: Math.max(dx, dy) });
      }
      // Text or controls that spill out of the nearest visible container.
      if (hasOwnText(el) || interactive(el)) {
        let box = el.parentElement;
        while (box && box !== scope && !isBox(box)) box = box.parentElement;
        if (box && box !== document.body && getComputedStyle(el).position !== "fixed") {
          const b = box.getBoundingClientRect();
          const over = Math.max(b.left - r.left, r.right - b.right, b.top - r.top, r.bottom - b.bottom);
          if (over > tolerance) issues.push({ kind: "spills-container", element: name(el), detail: \`extends \${Math.round(over)}px outside \${name(box)}\`, px: Math.round(over) });
        }
        // Off-screen: past the sides, or below the fold on a page that cannot scroll.
        const side = Math.max(-r.left, r.right - innerWidth);
        const below = pageScrolls && cs.position !== "fixed" ? 0 : r.bottom - innerHeight;
        const top = cs.position === "fixed" || !pageScrolls ? -r.top : 0;
        const off = Math.max(side, below, top);
        if (off > tolerance) issues.push({ kind: "off-screen", element: name(el), detail: \`\${Math.round(off)}px outside the \${innerWidth}×\${innerHeight} viewport\`, px: Math.round(off) });
      }
    }
    // Controls drawn on top of each other.
    const controls = els.filter(interactive);
    for (let i = 0; i < controls.length; i++) for (let j = i + 1; j < controls.length; j++) {
      const a = controls[i], b = controls[j];
      if (a.contains(b) || b.contains(a)) continue;
      const p = a.getBoundingClientRect(), q = b.getBoundingClientRect();
      const w = Math.min(p.right, q.right) - Math.max(p.left, q.left), h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
      if (w > tolerance && h > tolerance) issues.push({ kind: "overlap", element: name(a), detail: \`overlaps \${name(b)} by \${Math.round(w)}×\${Math.round(h)}px\`, px: Math.round(Math.min(w, h)) });
    }
    return issues;
})(${JSON.stringify(options.root ?? null)}, ${JSON.stringify(options.ignore ?? [])}, ${options.tolerance ?? 2})`) as Promise<LayoutIssue[]>;
}

/** Throws with every issue, grouped by kind, so the implementer sees what to fix and where. */
export function assertLayout(issues: LayoutIssue[], where: string) {
  if (!issues.length) return;
  const lines = issues.slice(0, 25).map((i) => `  - ${i.kind}: ${i.element}: ${i.detail}`);
  throw new Error(`Layout problems ${where} (${issues.length}):\n${lines.join("\n")}${issues.length > 25 ? `\n  … ${issues.length - 25} more` : ""}`);
}
