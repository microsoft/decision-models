import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SQLSearchLab } from "./sql-search-lab";
import { cancelSQL, executeSQL, loadCorpus, type Corpus, type SQLResult } from "@playgrounds/sql_search/frontend/sql-search";

const installScript = "# Standalone DuckDB script";
vi.mock("next/navigation", () => ({ usePathname: () => "/demos/sql-search" }));
vi.mock("@playgrounds/sql_search/frontend/sql-search", async importOriginal => ({
  ...await importOriginal<typeof import("@playgrounds/sql_search/frontend/sql-search")>(),
  loadCorpus: vi.fn(), executeSQL: vi.fn(), cancelSQL: vi.fn(),
}));
vi.mock("@playgrounds/sql_search/frontend/editor/sql-editor", () => ({
  SqlEditor: ({ value, onChange, onRun, running, disabled, showRunButton = true }: {
    value: string; onChange: (value: string) => void; onRun: () => void; running: boolean; disabled?: boolean; showRunButton?: boolean;
  }) => <><textarea aria-label="SQL query" value={value} onChange={event => onChange(event.target.value)} />
    {showRunButton && <button disabled={running || disabled} onClick={onRun}>Run SQL</button>}
    <button onClick={onRun}>Keyboard run</button></>,
}));
const corpus: Corpus = {
  version: "v1", hash: "hash", synthetic: true,
  tables: [{ name: "tickets", columns: { id: "INTEGER", body: "VARCHAR" }, rows: [{ id: 1, body: "Sample text" }] }],
  examples: [{ title: "Explore", sql: "SELECT * FROM tickets;" }, { title: "Semantic", sql: "SELECT md1_prob(body, 'q') FROM tickets;" }],
  model: { configured: false, provider: "pi", name: "test" },
  questions: { match: { type: "noul", instructions: "Does the content satisfy its condition?",
    criteria: { true: "Supports the condition.", false: "Does not support it." } } },
  limits: { result_rows: 100, evaluation_pairs: 500, timeout_seconds: 60 },
};
const result: SQLResult = {
  execution_id: "11111111-1111-4111-8111-111111111111",
  columns: [{ name: "probability", type: "DOUBLE" }], rows: [[0.8]],
  elapsed_ms: 12, evaluated_pairs: 1, requests: 1, cache_hits: 1, truncated: false,
  usage: [{ input_tokens: 20, output_tokens: 1 }], provider: "pi", model: "test", question_version: "v2",
  question_hash: "a".repeat(64), questions: corpus.questions,
};
beforeEach(() => {
  vi.mocked(loadCorpus).mockResolvedValue(corpus);
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  Object.defineProperty(Element.prototype, "scrollIntoView", { configurable: true, value: vi.fn() });
});
afterEach(() => {
  cleanup(); vi.clearAllMocks(); vi.unstubAllGlobals();
  Reflect.deleteProperty(Element.prototype, "scrollIntoView");
});

it("loads the corpus, selects examples and executes user-edited SQL", async () => {
  vi.mocked(executeSQL).mockResolvedValue(result);
  render(<SQLSearchLab installScript={installScript} />);
  expect(await screen.findByText("Sample text")).toBeInTheDocument();
  expect(screen.getByText(/Pi is not configured/)).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Typed Questions" })).toBeInTheDocument();
  expect(screen.getByRole("separator", { name: "Resize Sample corpus" })).toBeInTheDocument();
  const starterSelector = screen.getByRole("combobox", { name: "Starter query" });
  expect(starterSelector.closest(".playground-pane-heading")).toContainElement(screen.getByRole("heading", { name: "Corpus" }));
  expect(screen.getByRole("banner")).not.toContainElement(starterSelector);
  const runButton = screen.getByRole("button", { name: "Run SQL" });
  expect(runButton).toHaveClass("playground-run");
  expect(runButton.closest(".playground-pane-heading")).toContainElement(screen.getByRole("heading", { name: "SQL query" }));
  fireEvent.keyDown(screen.getByRole("combobox", { name: "Starter query" }), { key: "ArrowDown" });
  fireEvent.click(await screen.findByRole("option", { name: "Semantic" }));
  expect(screen.getByRole("textbox", { name: "SQL query" })).toHaveValue(corpus.examples[1].sql);
  fireEvent.change(screen.getByRole("textbox", { name: "SQL query" }), { target: { value: "SELECT md1(body,'custom',0.9) FROM tickets" } });
  fireEvent.click(screen.getByRole("button", { name: "Run SQL" }));
  expect(await screen.findByText("0.8000")).toBeInTheDocument();
  expect(executeSQL).toHaveBeenCalledWith("SELECT md1(body,'custom',0.9) FROM tickets", expect.any(String), expect.any(AbortSignal), corpus.questions);
  expect(screen.getByText(/1 evaluated pairs/)).toBeInTheDocument();
});

it("shows empty results, truncation and explicit execution errors", async () => {
  vi.mocked(executeSQL).mockResolvedValue({ ...result, rows: [], truncated: true });
  render(<SQLSearchLab installScript={installScript} />);
  await screen.findByText("Sample text");
  fireEvent.click(screen.getByRole("button", { name: "Run SQL" }));
  expect(await screen.findByText("No rows matched this query.")).toBeInTheDocument();
  expect(screen.getByText(/Output truncated/)).toBeInTheDocument();
  vi.mocked(executeSQL).mockRejectedValue(new Error("Pi authentication failed."));
  fireEvent.click(screen.getByRole("button", { name: "Run SQL" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Pi authentication failed.");
});

it("discloses typed SQL functions and the server-reported limits", async () => {
  vi.mocked(loadCorpus).mockResolvedValue({
    ...corpus, limits: { result_rows: 75, evaluation_pairs: 300, timeout_seconds: 45 },
  });
  render(<SQLSearchLab installScript={installScript} />);
  await screen.findByText("Sample text");
  expect(screen.getByText("SQL editor")).toBeInTheDocument();
  const summary = screen.getByText("SQL functions and limits").closest("summary")!;
  const details = summary.closest("details")!;
  expect(details).not.toHaveAttribute("open");
  fireEvent.click(screen.getByRole("button", { name: "Install SQL functions" }));
  expect(screen.getByRole("dialog", { name: "Use MD1 in your DuckDB" })).toBeInTheDocument();
  expect(details).not.toHaveAttribute("open");
  fireEvent.click(screen.getByRole("button", { name: "Close SQL installation guide" }));
  fireEvent.click(summary);
  expect(details).toHaveAttribute("open");
  expect(screen.getByText("md1_prob(content, condition)")).toBeVisible();
  expect(screen.getByText("md1(content, condition [, threshold])")).toBeVisible();
  expect(screen.getByText("DOUBLE")).toBeVisible();
  expect(screen.getByText("BOOLEAN")).toBeVisible();
  expect(screen.getByText("300 pairs")).toBeVisible();
  expect(screen.getByText("75 rows")).toBeVisible();
  expect(screen.getByText("45 seconds")).toBeVisible();
  expect(executeSQL).not.toHaveBeenCalled();
  fireEvent.click(summary);
  expect(details).not.toHaveAttribute("open");
});

it("sends edited decision instructions and criteria, and can reset defaults", async () => {
  vi.mocked(executeSQL).mockResolvedValue(result);
  render(<SQLSearchLab installScript={installScript} />);
  await screen.findByText("Sample text");
  fireEvent.change(screen.getByLabelText("Question 1 instructions"), { target: { value: "Only judge current incidents." } });
  fireEvent.change(screen.getByLabelText("Question 1 option 1 description"), { target: { value: "The condition is current." } });
  fireEvent.click(screen.getByRole("button", { name: "Run SQL" }));
  await screen.findByText("0.8000");
  expect(executeSQL).toHaveBeenLastCalledWith(corpus.examples[0].sql, expect.any(String), expect.any(AbortSignal), {
    match: { ...corpus.questions.match, instructions: "Only judge current incidents.",
      criteria: { ...corpus.questions.match.criteria, true: "The condition is current." } },
  });
  fireEvent.click(screen.getByRole("button", { name: "Reset defaults" }));
  expect(screen.getByLabelText("Question 1 instructions")).toHaveValue(corpus.questions.match.instructions);
});

it("blocks invalid question JSON for both button and keyboard execution", async () => {
  render(<SQLSearchLab installScript={installScript} />);
  await screen.findByText("Sample text");
  fireEvent.click(screen.getByRole("tab", { name: "Code" }));
  fireEvent.change(screen.getByLabelText("Questions JSON"), { target: { value: '{"questions": {}}' } });
  expect(screen.getByRole("button", { name: "Run SQL" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Keyboard run" }));
  expect(executeSQL).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Reset defaults" }));
  expect(screen.getByRole("button", { name: "Run SQL" })).toBeEnabled();
});

it("disables the header run control for blank SQL", async () => {
  render(<SQLSearchLab installScript={installScript} />);
  await screen.findByText("Sample text");
  fireEvent.change(screen.getByRole("textbox", { name: "SQL query" }), { target: { value: "  " } });
  expect(screen.getByRole("button", { name: "Run SQL" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Keyboard run" }));
  expect(executeSQL).not.toHaveBeenCalled();
});

it("cancels the same running execution and prevents duplicate runs", async () => {
  vi.mocked(cancelSQL).mockResolvedValue();
  vi.mocked(executeSQL).mockImplementation((_, __, signal) => new Promise((_, reject) => {
    signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
  }));
  render(<SQLSearchLab installScript={installScript} />);
  await screen.findByText("Sample text");
  fireEvent.click(screen.getByRole("button", { name: "Run SQL" }));
  expect(screen.getByRole("button", { name: "Run SQL" })).toBeDisabled();
  expect(screen.getByLabelText("Question 1 instructions")).toBeDisabled();
  expect(screen.getByRole("button", { name: "Cancel query" }).closest(".playground-pane-heading")).toContainElement(screen.getByRole("heading", { name: "SQL query" }));
  fireEvent.click(screen.getByRole("button", { name: "Cancel query" }));
  await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("SQL execution cancelled."));
  expect(cancelSQL).toHaveBeenCalledWith(vi.mocked(executeSQL).mock.calls[0][1]);
  await waitFor(() => expect(screen.getByRole("button", { name: "Run SQL" })).toBeEnabled());
});

it("disconnects the original query when cancellation cannot reach its API replica", async () => {
  vi.mocked(cancelSQL).mockRejectedValue(new Error("This SQL execution is not running."));
  vi.mocked(executeSQL).mockImplementation((_, __, signal) => new Promise((_, reject) => {
    signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
  }));
  render(<SQLSearchLab installScript={installScript} />);
  await screen.findByText("Sample text");
  fireEvent.click(screen.getByRole("button", { name: "Run SQL" }));
  fireEvent.click(screen.getByRole("button", { name: "Cancel query" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Run SQL" })).toBeEnabled());
  expect(vi.mocked(executeSQL).mock.calls[0][2].aborted).toBe(true);
  expect(screen.getByRole("alert")).toHaveTextContent("This SQL execution is not running.");
  expect(screen.getByRole("alert")).toHaveTextContent("Stopped waiting and disconnected");
});
