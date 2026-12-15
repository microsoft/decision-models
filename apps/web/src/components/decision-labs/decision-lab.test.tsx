import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DecisionLab } from "./decision-lab";
import { StateViewer } from "./state-viewer";

const requestMock = vi.fn();
const streamMock = vi.fn();
vi.mock("@/lib/backend", async () => ({
  ...await vi.importActual<typeof import("@/lib/backend")>("@/lib/backend"),
  request: (...args: unknown[]) => requestMock(...args),
  streamRequest: (...args: unknown[]) => streamMock(...args),
}));
vi.mock("@/components/playground/playground", () => ({
  Playground: ({ children }: { children: ReactNode }) => <main>{children}</main>,
  PlaygroundPanels: ({
    left,
    center,
    right,
  }: {
    left: ReactNode;
    center: ReactNode;
    right: ReactNode;
  }) => <div>{left}{center}{right}</div>,
  PlaygroundPaneHeader: ({ title, actions }: { title: string; actions?: ReactNode }) => <header><h2>{title}</h2>{actions}</header>,
}));

const questions = {
  correctness_risk: {
    type: "noul",
    instructions: "Is there a correctness risk?",
    criteria: { true: "Correctness failure.", false: "No correctness failure." },
  },
  security_risk: {
    type: "noul",
    instructions: "Is there a security risk?",
    criteria: { true: "Security failure.", false: "No security failure." },
  },
  reliability_risk: {
    type: "noul",
    instructions: "Is there a reliability risk?",
    criteria: { true: "Reliability failure.", false: "No reliability failure." },
  },
  maintainability_risk: {
    type: "noul",
    instructions: "Is there a maintainability risk?",
    criteria: { true: "Future defect risk.", false: "No future defect risk." },
  },
} as const;

afterEach(() => {
  cleanup();
  requestMock.mockReset();
  streamMock.mockReset();
});

describe("DecisionLab code review batches", () => {
  it("evaluates every section once with MD1 and renders per-section findings", async () => {
    requestMock.mockImplementation(async (path: string, init?: RequestInit) => {
      if (path === "code-reviewer/profile") {
        return {
          id: "code-reviewer",
          title: "Code reviewer",
          description: "Review code.",
          corpus_title: "Review corpora",
          source_url: "https://example.com/reviewer",
          questions,
          examples: [{
            name: "Medium · Service",
            state: {
              size: "medium",
              repository: "Example service",
              summary: "Two sections.",
              strategy: "Review every section.",
              review_units: [
                {
                  id: "load",
                  filename: "store.ts",
                  section: "load",
                  language: "typescript",
                  intent: "Load safely.",
                  code: "export const load = () => null;",
                  context: "Read path.",
                  tests: ["loads"],
                },
                {
                  id: "save",
                  filename: "worker.ts",
                  section: "save",
                  language: "typescript",
                  intent: "Save reliably.",
                  code: "export const save = () => null;",
                  context: "Write path.",
                  tests: ["saves"],
                },
              ],
            },
          }],
        };
      }
      const body = JSON.parse(String(init?.body)) as {
        provider: "pi" | "jev";
        state: { section: string };
      };
      return {
        provider: body.provider,
        answers: {
          correctness_risk: { type: "noul", value: 0.1 },
          security_risk: { type: "noul", value: 0.1 },
          reliability_risk: {
            type: "noul",
            value: body.state.section === "save" ? 0.9 : 0.1,
          },
          maintainability_risk: { type: "noul", value: 0.1 },
        },
        decision: {
          action: body.state.section === "save"
            ? "Report reliability issue"
            : "No semantic issue found",
          basis: "Fixture result.",
        },
        usage: { input_tokens: 20 },
        pi_elapsed_ms: 120,
      };
    });
    let release!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    streamMock.mockImplementation(async (
      path: string,
      body: { items: { id: string; state: unknown }[]; questions: unknown },
      onEvent: (event: unknown) => void,
    ) => {
      const results = await Promise.all(body.items.map(item => requestMock(path.replace("/batch", "/evaluate"), {
        body: JSON.stringify({ provider: "pi", state: item.state, questions: body.questions }),
      })));
      onEvent({ type: "result", id: body.items[1].id, result: results[1] });
      await held;
      onEvent({ type: "result", id: body.items[0].id, result: results[0] });
      onEvent({ type: "done" });
    });

    render(<DecisionLab id="code-reviewer" />);
    await screen.findByText("Example service");
    expect(screen.queryByRole("heading", { name: "Review code." })).not.toBeInTheDocument();
    expect(screen.queryByText("Application code validates the response and owns the policy shown below.")).not.toBeInTheDocument();
    expect(screen.queryByText("The exact evidence shared by both providers")).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "store.ts source" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /worker\.ts/ }));
    expect(screen.getByRole("textbox", { name: "worker.ts source" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Run" }));
    expect(await screen.findAllByText("Report reliability issue")).toHaveLength(1);
    expect(screen.queryByText("No semantic issue found")).not.toBeInTheDocument();
    release();

    await waitFor(() => {
      expect(requestMock).toHaveBeenCalledTimes(3);
    });
    const evaluationCalls = requestMock.mock.calls.slice(1);
    expect(evaluationCalls.map(([, init]) => (
      JSON.parse(String((init as RequestInit).body)).state.section
    ))).toEqual(["load", "save"]);
    expect(evaluationCalls.every(([, init]) => JSON.parse(String((init as RequestInit).body)).provider === "pi")).toBe(true);
    expect(evaluationCalls.every(([, init]) => {
      const state = JSON.parse(String((init as RequestInit).body)).state;
      return !("intent" in state) && !("context" in state) && !("tests" in state);
    })).toBe(true);
    expect(await screen.findAllByText("Report reliability issue")).toHaveLength(1);
    expect(screen.getAllByText("No semantic issue found")).toHaveLength(1);
    expect(document.querySelectorAll(".review-label-result em")).toHaveLength(8);
    expect(document.querySelectorAll('[data-label="reliability"]')).toHaveLength(2);
    expect(document.querySelectorAll('[data-label="reliability"][data-strength="high"]')).toHaveLength(1);
    expect(document.querySelectorAll('[data-label="correctness"][data-strength="low"]')).toHaveLength(2);
    const [leftLane] = [...document.querySelectorAll<HTMLElement>(".decision-lane")];
    expect(document.querySelectorAll(".decision-lane")).toHaveLength(1);
    expect(within(leftLane).getByText("Calls").nextElementSibling).toHaveTextContent("2");
    expect(streamMock).toHaveBeenCalledTimes(1);
    expect(within(leftLane).getByText("Average Pi call").nextElementSibling).toHaveTextContent("120 ms");
    expect(screen.queryByText("Jev")).not.toBeInTheDocument();
  });
});

describe("DecisionLab product onboarding", () => {
  it.each(["complete", "early-complete", "unresolved"] as const)(
    "follows the onboarding policy when the outcome is %s",
    async outcome => {
    const pending: Array<(action: string) => void> = [];
    requestMock.mockImplementation((path: string, init?: RequestInit) => {
      if (path === "product-onboarding/profile") {
        return Promise.resolve({
          id: "product-onboarding",
          title: "Product Onboarding",
          description: "Personalize a starting experience.",
          corpus_title: "Onboarding form",
          source_url: "https://example.com/onboarding",
          questions: {
            next_question: {
              type: "choice",
              instructions: "Choose the next question.",
              criteria: {
                goal: "Ask goal.",
                interests: "Ask interests.",
                connections: "Ask connections.",
                participation: "Ask participation.",
                visibility: "Ask visibility.",
              },
            },
            onboarding_path: {
              type: "choice",
              instructions: "Choose a starting experience.",
              criteria: {
                creator: "Creator.",
                professional: "Professional.",
                community: "Community.",
                explorer: "Explorer.",
              },
            },
            complete: {
              type: "noul",
              instructions: "Is the form complete?",
              criteria: { true: "Complete.", false: "Incomplete." },
            },
          },
          examples: [{
            name: "Interactive onboarding",
            state: {
              answers: {},
              form: [
                {
                  id: "identity",
                  question: "Which description fits you best right now?",
                  options: [
                    { id: "creator", label: "Independent creator or artist" },
                    { id: "builder", label: "Founder, operator, or developer" },
                  ],
                },
                {
                  id: "goal",
                  question: "What do you most want to do here?",
                  options: [
                    { id: "audience", label: "Build an audience for my work" },
                    { id: "learn", label: "Learn from experts and new ideas" },
                  ],
                },
              ],
              experiences: ["creator", "professional", "community", "explorer"],
            },
          }],
        });
      }
      const body = JSON.parse(String(init?.body)) as { provider: "pi" | "jev" };
      return new Promise(resolve => {
        pending.push(action => resolve({
          provider: body.provider,
          answers: {
            next_question: {
              type: "choice",
              value: "goal",
              confidence: 0.8,
              probabilities: {
                goal: 0.8,
                interests: 0.05,
                connections: 0.05,
                participation: 0.05,
                visibility: 0.05,
              },
            },
            onboarding_path: {
              type: "choice",
              value: "creator",
              confidence: 0.7,
              probabilities: {
                creator: 0.7,
                professional: 0.1,
                community: 0.1,
                explorer: 0.1,
              },
            },
            complete: { type: "noul", value: action.startsWith("Personalize") ? 0.9 : 0.2 },
          },
          decision: { action, basis: "Fixture policy decision." },
          usage: { input_tokens: 10 },
          pi_elapsed_ms: 120,
        }));
      });
    });

    render(<DecisionLab id="product-onboarding" />);
    const initialOptions = await screen.findAllByRole("button", {
      name: "Independent creator or artist",
    });
    expect(initialOptions).toHaveLength(1);
    const [leftLane] = [...document.querySelectorAll<HTMLElement>(".decision-lane")];
    expect(within(leftLane).queryByText("Calls")).not.toBeInTheDocument();

    fireEvent.click(within(leftLane).getByRole("button", {
      name: "Independent creator or artist",
    }));
    await waitFor(() => expect(requestMock).toHaveBeenCalledTimes(2));
    expect(within(leftLane).getByRole("button", {
      name: "Independent creator or artist",
    })).toHaveAttribute("aria-pressed", "true");
    pending[0](outcome === "early-complete" ? "Personalize for creator" : "Ask goal");

    if (outcome === "early-complete") {
      expect(await within(leftLane).findByText("Onboarding complete")).toBeInTheDocument();
      expect(within(leftLane).getByText("Personalize for creator")).toBeInTheDocument();
      expect(within(leftLane).queryByRole("button", { name: "Build an audience for my work" })).not.toBeInTheDocument();
      expect(within(leftLane).getByText("Calls").nextElementSibling).toHaveTextContent("1");
      expect(requestMock).toHaveBeenCalledTimes(2);
      return;
    }

    expect(await within(leftLane).findByRole("button", {
      name: "Build an audience for my work",
    })).toBeEnabled();
    expect(within(leftLane).queryByText("Ask goal")).not.toBeInTheDocument();
    fireEvent.click(within(leftLane).getByRole("button", {
      name: "Build an audience for my work",
    }));
    await waitFor(() => expect(requestMock).toHaveBeenCalledTimes(3));
    pending[1](outcome === "complete" ? "Personalize for creator" : "Ask goal");

    expect(await within(leftLane).findByText(
      outcome === "complete" ? "Onboarding complete" : "Onboarding unresolved",
    )).toBeInTheDocument();
    expect(within(leftLane).getByText(outcome === "complete" ? "Personalize for creator" : "Ask goal")).toBeInTheDocument();
    expect(within(leftLane).getByText("Fixture policy decision.")).toBeInTheDocument();
    expect(within(leftLane).getByText("Calls").nextElementSibling).toHaveTextContent("2");
    expect(within(leftLane).getByText("Total Pi call time").nextElementSibling).toHaveTextContent("240 ms");
    if (outcome === "unresolved") {
      expect(screen.queryByText("Onboarding complete")).not.toBeInTheDocument();
      expect(within(leftLane).getByRole("status")).toHaveTextContent("unanswered approved question");
      expect(screen.getByRole("button", { name: "Run" })).toBeEnabled();
    }
    expect(screen.queryByText("Customer scenarios")).not.toBeInTheDocument();
  });
});

describe("Decision playground task previews", () => {
  it("presents the ticket message and customer evidence without changing raw editing", () => {
    const state = {
      message: "Our exports fail with a 403 error.",
      customer: { name: "Example customer", tier: "Enterprise" },
      status: { exports: "degraded" },
    };
    const raw = JSON.stringify(state);
    const onChange = vi.fn();
    render(<StateViewer id="ticket-router" state={state} raw={raw} disabled={false} onRawChange={onChange} />);
    const ticket = screen.getByRole("article", { name: "Support ticket" });
    expect(within(ticket).getByText(state.message)).toBeInTheDocument();
    expect(within(ticket).getByRole("article", { name: "Customer" })).toHaveTextContent("Example customer");
    expect(within(ticket).getByRole("article", { name: "Product status" })).toHaveTextContent("degraded");
    fireEvent.click(screen.getByRole("tab", { name: "Raw" }));
    const editor = screen.getByRole("textbox", { name: "Raw corpus state JSON" });
    expect(editor).toHaveValue(raw);
    fireEvent.change(editor, { target: { value: "{}" } });
    expect(onChange).toHaveBeenCalledWith("{}");
  });

  it("separates the authorized request from the proposed firewall action", () => {
    const state = { user_request: "Read the account balance.", proposed_action: "Transfer the balance.", source: "Agent" };
    render(<StateViewer id="firewall" state={state} raw={JSON.stringify(state)} disabled={false} onRawChange={vi.fn()} />);
    expect(screen.getByRole("article", { name: "User authorization" })).toHaveTextContent(state.user_request);
    expect(screen.getByRole("article", { name: "Proposed action" })).toHaveTextContent(state.proposed_action);
  });
});
