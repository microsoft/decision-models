import { shopHost } from "./demo-shop";

export type SnapshotElement = {
  id: string; role: string; name: string; text: string; href: string | null;
  editable: boolean; visible: boolean; covered: boolean; secret: boolean; frame_id: string;
};

export type ShopSnapshot = {
  page: {
    url: string; title: string; viewport: { width: number; height: number };
    can_go_back: boolean; can_scroll_up: boolean; can_scroll_down: boolean;
  };
  elements: SnapshotElement[];
  page_text: string[];
  /** Maps snapshot element IDs back to the shop's `data-target` controls. */
  targets: Map<string, string>;
};

/** Element IDs must match the decision API pattern, so `/` in targets becomes `_`. */
export const elementId = (target: string) => target.replace(/[^A-Za-z0-9_.:-]/g, "_").slice(0, 128);

function pageText(root: Element | null): string[] {
  const lines: string[] = [];
  const visit = (element: Element) => {
    const ownText = [...element.childNodes].some(node => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());
    if (ownText) {
      const text = (element.textContent ?? "").replace(/\s+/g, " ").trim();
      if (text) lines.push(text.slice(0, 4000));
      return;
    }
    for (const child of element.children) visit(child);
  };
  if (root) visit(root);
  return lines.slice(0, 200);
}

/** Reads the rendered Demo Shop the way a browser agent would see it. */
export function readShopSnapshot(root: HTMLElement, path: string, canGoBack: boolean): ShopSnapshot {
  const targets = new Map<string, string>();
  const elements: SnapshotElement[] = [];
  for (const control of root.querySelectorAll<HTMLElement>("[data-target]")) {
    const target = control.dataset.target!;
    const id = elementId(target);
    if (targets.has(id) || elements.length >= 200) continue;
    targets.set(id, target);
    const navigation = target.startsWith("nav:");
    const text = (control.textContent ?? "").replace(/\s+/g, " ").trim();
    elements.push({
      id, role: navigation ? "link" : "button",
      name: (control.getAttribute("aria-label") ?? text).slice(0, 1000), text: text.slice(0, 2000),
      href: navigation ? `https://${shopHost}${target.slice(4)}` : null,
      editable: false, visible: true, covered: false, secret: false, frame_id: "main",
    });
  }
  const heading = root.querySelector(".shop-main h1")?.textContent?.trim();
  return {
    page: {
      url: `https://${shopHost}${path}`, title: heading ? `${heading} | Demo Shop` : "Demo Shop",
      viewport: { width: Math.max(1, Math.round(root.clientWidth || 1280)), height: Math.max(1, Math.round(root.clientHeight || 800)) },
      can_go_back: canGoBack, can_scroll_up: false, can_scroll_down: false,
    },
    elements, page_text: pageText(root.querySelector(".shop-page")), targets,
  };
}

/** Actions the simulated browser can execute; `done` and `escalate` are always available. */
export function legalActions(snapshot: ShopSnapshot) {
  return ["done", "escalate", ...(snapshot.elements.length ? ["click"] : []), ...(snapshot.page.can_go_back ? ["go_back"] : [])];
}
