import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { TddHub } from "./tdd-hub";
import { TddCompare } from "./tdd-compare";
import { TestsPanel } from "./tests-panel";
import { tddData } from "./data";
import type { LaneTests } from "./types";

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("links all published comparisons and copies the full skill with frontmatter", async () => {
  const skill = "---\nname: tdd-md1\n---\n# Decision-Driven Development\n";
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText }, userAgent: navigator.userAgent });
  render(<TddHub subdemos={tddData.subdemos} skill={skill} />);
  for (const subdemo of tddData.subdemos) {
    expect(screen.getByRole("link", { name: new RegExp(subdemo.title) })).toHaveAttribute("href", `/demos/software-factory/${subdemo.slug}`);
  }
  const trigger = screen.getByRole("button", { name: "Read & copy the Decision-Driven Development skill" });
  trigger.focus();
  fireEvent.click(trigger);
  expect(screen.getByRole("textbox", { name: "Decision-Driven Development skill content" })).toHaveValue(skill);
  fireEvent.click(screen.getByRole("button", { name: "Copy skill" }));
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Full skill copied"));
  expect(writeText).toHaveBeenCalledExactlyOnceWith(skill);
  fireEvent.keyDown(document, { key: "Escape" });
  await waitFor(() => expect(trigger).toHaveFocus());
});

it("preserves sandbox isolation while changing device size and lane focus", () => {
  const { container } = render(<TddCompare subdemo={tddData.subdemos[0]} />);
  expect(container.querySelectorAll("iframe")).toHaveLength(2);
  for (const iframe of container.querySelectorAll("iframe")) {
    expect(iframe).toHaveAttribute("sandbox", "allow-scripts allow-pointer-lock");
  }
  fireEvent.click(within(screen.getByRole("group", { name: "Viewport" })).getByRole("button", { name: "Mobile" }));
  expect(container.querySelector("iframe")).toHaveStyle({ width: "390px", height: "844px" });
  fireEvent.click(within(screen.getByRole("group", { name: "Layout" })).getByRole("button", { name: "TDD with MD1" }));
  expect(container.querySelectorAll("iframe")).toHaveLength(1);
  expect(container.querySelector("iframe")).toHaveAttribute("src", tddData.subdemos[0].lanes.md1?.appUrl);
  fireEvent.click(screen.getByRole("tab", { name: "Hill climbing" }));
  expect(screen.getByRole("img", { name: /Share of each lane/ })).toBeInTheDocument();
});

it("reports failed test downloads, supports retry, and aborts on leaving the panel", async () => {
  const tests: LaneTests = { sources: { "tests/e2e/app.spec.ts": "published test source" }, matrix: null, calibration: [], disputes: null };
  const fetcher = vi.fn()
    .mockResolvedValueOnce(new Response("", { status: 503 }))
    .mockResolvedValueOnce(Response.json(tests));
  vi.stubGlobal("fetch", fetcher);
  const { unmount } = render(<TestsPanel subdemo={tddData.subdemos[0]} />);
  await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("HTTP 503"));
  fireEvent.click(screen.getByRole("button", { name: "Retry loading tests" }));
  await waitFor(() => expect(screen.getByLabelText("Source of tests/e2e/app.spec.ts")).toHaveTextContent("published test source"));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  const signal: AbortSignal = fetcher.mock.calls[1][1].signal;
  unmount();
  expect(signal.aborted).toBe(true);
});
