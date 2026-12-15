import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ClassifierLab } from "./classifier-lab";
import { breadthLabels, promptSetSchema, requirementLabels } from "@playgrounds/query_router/frontend/classifier";

vi.mock("next/navigation", () => ({ usePathname: () => "/demos/query-router" }));

const defaultPrompts = promptSetSchema.parse({
  requirement: { type: "choice", instructions: "Classify the required operation carefully.", criteria: Object.fromEntries(requirementLabels.map(label => [label, `Evidence for ${label}.`])) },
  breadth: { type: "choice", instructions: "Classify the required evidence breadth.", criteria: Object.fromEntries(breadthLabels.map(label => [label, `Evidence breadth ${label}.`])) },
});
beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(Response.json(defaultPrompts)));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("keeps editable queries and questions without comparison or alignment controls", async () => {
  render(<ClassifierLab />);
  await screen.findByLabelText("Question 1 instructions");
  expect(screen.getByRole("region", { name: "Query classification" })).toBeInTheDocument();
  expect(document.querySelectorAll(".playground-panels > [data-panel]")).toHaveLength(2);
  expect(screen.getByRole("button", { name: "Add question" })).toBeDisabled();
  expect(screen.getByText("Microsoft-Decision-1 labels")).toBeInTheDocument();
  expect(screen.queryByText("Sol labels")).not.toBeInTheDocument();
  expect(screen.queryByText("Jev")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Align with/ })).not.toBeInTheDocument();
  expect(screen.queryByRole("tab", { name: /Align/ })).not.toBeInTheDocument();
  expect(document.querySelectorAll(".label-group")).toHaveLength(10);
  expect(vi.mocked(fetch).mock.calls.every(([url]) => String(url).includes("/classifier/"))).toBe(true);
  expect(screen.queryByRole("button", { name: /sign in/i })).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Source" })).toHaveAttribute("href", expect.stringContaining("microsoft/decision-models"));
});

it("sends edited specs only to MD1 and preserves local query editing", async () => {
  const result = {
    index: 0,
    requirement: { label: "none", confidence: 1, probabilities: { none: 1 } },
    breadth: { label: "0", confidence: 1, probabilities: { "0": 1 } },
  };
  let finish!: (response: Response) => void;
  const fetchMock = vi.fn<typeof fetch>(async input => {
    const url = String(input);
    if (url.endsWith("/classifier/prompts")) return Response.json(defaultPrompts);
    if (url.endsWith("/classifier/classify")) return new Promise<Response>(resolve => { finish = resolve; });
    throw new Error(`Unexpected request: ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  render(<ClassifierLab />);
  await screen.findByLabelText("Question 1 instructions");
  for (let count = 10; count > 1; count--) fireEvent.click(screen.getByRole("button", { name: "Remove query 2" }));
  fireEvent.change(screen.getByLabelText("Add a test query"), { target: { value: "Summarize the supplied paragraph." } });
  fireEvent.click(screen.getByRole("button", { name: "Add query" }));
  fireEvent.click(screen.getByRole("button", { name: "Remove query 1" }));
  const customInstructions = "Classify the explicitly required outcome only.";
  fireEvent.change(screen.getByLabelText("Question 1 instructions"), { target: { value: customInstructions } });
  fireEvent.click(screen.getByRole("tab", { name: "Code" }));
  const code = screen.getByRole("textbox", { name: "Questions JSON" });
  fireEvent.click(screen.getByRole("button", { name: "Run" }));
  await waitFor(() => expect(finish).toBeDefined());
  expect(code).toHaveAttribute("readonly");
  expect(screen.getByRole("button", { name: "Add query" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Reset" })).toBeDisabled();
  finish(Response.json({ results: [result] }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Run" })).toBeEnabled());
  expect(screen.getByText("Breadth 0")).toBeInTheDocument();
  expect(fetchMock).toHaveBeenCalledTimes(2);
  const body = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
  expect(body.provider).toBe("pi");
  expect(body.queries).toEqual(["Summarize the supplied paragraph."]);
  expect(body.prompts.requirement.instructions).toBe(customInstructions);
  expect(body.prompts.requirement.criteria).toEqual(defaultPrompts.requirement.criteria);
});

it("blocks invalid JSON and unsupported classifier primitives", async () => {
  render(<ClassifierLab />);
  await screen.findByLabelText("Question 1 instructions");
  fireEvent.click(screen.getByRole("tab", { name: "Code" }));
  const code = screen.getByRole("textbox", { name: "Questions JSON" });
  fireEvent.change(code, { target: { value: "{" } });
  expect(screen.getByRole("button", { name: "Run" })).toBeDisabled();
  fireEvent.change(code, { target: { value: JSON.stringify({ questions: {
    ...defaultPrompts, breadth: { type: "score", instructions: "How much evidence?", criteria: ["None.", "Lots."] },
  } }) } });
  expect(screen.getByRole("alert")).toHaveTextContent("breadth must remain a choice");
  fireEvent.click(screen.getByRole("button", { name: "Reset defaults" }));
  expect(screen.getByRole("button", { name: "Run" })).toBeEnabled();
});

it("shows a spec loading error and lets the user retry", async () => {
  vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockRejectedValueOnce(new Error("Network unavailable")).mockResolvedValue(Response.json(defaultPrompts)));
  render(<ClassifierLab />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Cannot reach the backend");
  expect(screen.getByRole("button", { name: "Run" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Retry loading questions" }));
  await screen.findByLabelText("Question 1 instructions");
  expect(screen.getByRole("button", { name: "Run" })).toBeEnabled();
});

it("averages latency over completed queries after a partial failure and displays overflow breadth", async () => {
  const fetchMock = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json(defaultPrompts))
    .mockImplementationOnce(async () => Response.json({
      results: [{
        index: 0,
        requirement: { label: "none", confidence: 1, probabilities: { none: 1 } },
        breadth: { label: "10", confidence: 1, probabilities: { "10": 1 } },
      }],
      pi_elapsed_ms: 100,
    }))
    .mockImplementationOnce(async () => Response.json({
      results: [{
        index: 0,
        requirement: { label: "none", confidence: 1, probabilities: { none: 1 } },
        breadth: { label: "0", confidence: 1, probabilities: { "0": 1 } },
      }],
      pi_elapsed_ms: 100,
    }))
    .mockResolvedValueOnce(Response.json({ detail: "Foundry unavailable." }, { status: 503 }));
  vi.stubGlobal("fetch", fetchMock);
  render(<ClassifierLab />);
  await screen.findByLabelText("Question 1 instructions");
  fireEvent.click(screen.getByRole("button", { name: "Run" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Foundry unavailable.");
  expect(screen.getByText("100 ms")).toBeInTheDocument();
  expect(screen.getByText("Breadth 10+")).toBeInTheDocument();
  expect(fetchMock).toHaveBeenCalledTimes(4);
});
