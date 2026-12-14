import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ComputerUseLab } from "./computer-use-lab";

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  Object.defineProperty(Element.prototype, "scrollIntoView", { configurable: true, value: vi.fn() });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const shop = () => within(screen.getByLabelText("Demo Shop preview"));
const address = () => screen.getByLabelText("Address").textContent;

function decision(status: "execute" | "done" | "escalate", action: string, target: string | null = null) {
  return {
    provider: "pi", status, action, target_id: target, confidence: 0.9, rationale: `${action} ${target ?? ""}`.trim(),
    question_version: "v", policy_version: "v", probabilities: {}, usage: {}, spec_answers: {},
    answers: { action: { choice: action, selected_probability: 0.9, probabilities: {} }, satisfied: { yes_probability: status === "done" ? 0.95 : 0.05 } },
    pi_elapsed_ms: 120,
  };
}

function mockDecisions(...decisions: ReturnType<typeof decision>[]) {
  const fetcher = vi.fn<typeof fetch>(async () => Response.json(decisions.shift()));
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}

const body = (fetcher: ReturnType<typeof mockDecisions>, call: number) => JSON.parse(String(fetcher.mock.calls[call][1]?.body));

it("lets MD1 choose each step and performs it in the simulated browser", async () => {
  const fetcher = mockDecisions(
    decision("execute", "click", "add:backpack"),
    decision("execute", "click", "nav:_cart"),
    decision("execute", "click", "nav:_checkout"),
    decision("execute", "click", "place-order"),
    decision("done", "done"),
  );
  render(<ComputerUseLab stepDelayMs={0} />);
  fireEvent.click(screen.getByRole("button", { name: "Run" }));
  await waitFor(() => expect(screen.getAllByText("Done").length).toBeGreaterThan(0));
  expect(shop().getByRole("heading", { name: "Order confirmed" })).toBeInTheDocument();
  expect(address()).toBe("demo-shop.test/orders/DEMO-1003");
  expect(fetcher).toHaveBeenCalledTimes(5);
  expect(fetcher.mock.calls[0][0]).toBe("/api/backend/computer/decide");
  const first = body(fetcher, 0);
  expect(first).toMatchObject({ provider: "pi", page: { url: "https://demo-shop.test/", can_go_back: false } });
  expect(first.task).toContain("Trail Backpack");
  expect(first.legal_actions).toEqual(["done", "escalate", "click"]);
  expect(first.elements).toContainEqual(expect.objectContaining({ id: "add:backpack", name: "Add Trail Backpack to cart", role: "button" }));
  expect(first.elements).toContainEqual(expect.objectContaining({ id: "nav:_cart", role: "link", href: "https://demo-shop.test/cart" }));
  expect(first.questions).toHaveProperty("action");
  expect(first.page_text).toContain("Shop everyday essentials");
  const second = body(fetcher, 1);
  expect(second.page_text.join("\n")).toContain("Trail Backpack added to cart");
  expect(second.recent_actions).toEqual([{ action: "click", target: "add:backpack", outcome: "executed" }]);
  expect(body(fetcher, 2).legal_actions).toContain("go_back");
});

it("supports going back, stops on escalation, and shows backend errors", async () => {
  mockDecisions(decision("execute", "click", "nav:_cart"), decision("execute", "go_back"), decision("escalate", "escalate"));
  render(<ComputerUseLab stepDelayMs={0} />);
  fireEvent.click(screen.getByRole("button", { name: "Run" }));
  await waitFor(() => expect(screen.getAllByText("Escalated").length).toBeGreaterThan(0));
  expect(address()).toBe("demo-shop.test/");
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ detail: "Your free playground quota is exhausted." }, { status: 429 })));
  fireEvent.click(screen.getByRole("button", { name: "Run" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Your free playground quota is exhausted.");
});

it("lets the user take over manually when idle and resets to the sample start", () => {
  render(<ComputerUseLab stepDelayMs={0} />);
  fireEvent.click(shop().getByRole("button", { name: "Add Insulated Bottle to cart" }));
  expect(shop().getByRole("status")).toHaveTextContent("Insulated Bottle added to cart");
  fireEvent.click(shop().getByRole("button", { name: "Cart (1)" }));
  expect(address()).toBe("demo-shop.test/cart");
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  expect(address()).toBe("demo-shop.test/");
  fireEvent.click(screen.getByRole("button", { name: "Reset" }));
  expect(shop().getByRole("button", { name: "Cart (0)" })).toBeInTheDocument();
});

it("shows the Typed Questions editor with the browser control questions, locked while running", async () => {
  vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => {})));
  render(<ComputerUseLab stepDelayMs={0} />);
  expect(screen.getByRole("separator", { name: "Resize Typed Questions" })).toBeInTheDocument();
  for (const id of ["action", "target", "satisfied"]) expect(screen.getAllByDisplayValue(id).length).toBeGreaterThan(0);
  fireEvent.click(screen.getByRole("button", { name: "Run" }));
  await waitFor(() => expect(screen.getAllByDisplayValue("action")[0]).toBeDisabled());
  fireEvent.click(screen.getByRole("button", { name: "Stop" }));
  expect(screen.getAllByText("Stopped").length).toBeGreaterThan(0);
});

it("locks every manual shop control during a run and restores them on stop", async () => {
  vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => {})));
  render(<ComputerUseLab stepDelayMs={0} />);
  const add = shop().getByRole("button", { name: "Add Trail Backpack to cart" });
  add.focus();
  fireEvent.click(screen.getByRole("button", { name: "Run" }));
  await waitFor(() => expect(add).toBeDisabled());
  for (const control of shop().getAllByRole("button")) expect(control).toBeDisabled();
  fireEvent.click(add);
  expect(shop().getByRole("button", { name: "Cart (0)" })).toBeInTheDocument();
  expect(shop().queryByRole("status")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Stop" }));
  expect(add).toBeEnabled();
  fireEvent.click(add);
  expect(shop().getByRole("button", { name: "Cart (1)" })).toBeInTheDocument();
});
