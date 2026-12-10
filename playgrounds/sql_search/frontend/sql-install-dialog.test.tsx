import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { SQLInstallDialog } from "./sql-install-dialog";

const script = readFileSync("public/sql-search/md1_duckdb.py", "utf8");

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("opens an accurate installation guide and restores focus on Escape", async () => {
  render(<SQLInstallDialog script={script} />);
  const trigger = screen.getByRole("button", { name: "Install SQL functions" });
  trigger.focus();
  fireEvent.click(trigger);
  expect(screen.getByRole("dialog", { name: "Use MD1 in your DuckDB" })).toBeInTheDocument();
  expect(screen.getByText(/not a published DuckDB extension/)).toBeInTheDocument();
  expect(screen.getByText('python -m pip install "duckdb>=1.4,<2" "pyarrow>=21,<24" "httpx>=0.28,<1"')).toBeInTheDocument();
  expect(screen.getByLabelText("Complete DuckDB Python script")).toHaveTextContent(script.replace(/\s+/g, " ").trim());
  expect(script).not.toContain("pi_demos");
  expect(script).toContain("class MD1Evaluator:");
  expect(script).toContain("def md1_query(connection):");
  expect(screen.getByText(/No Pi demos library/)).toBeInTheDocument();
  expect(screen.getByText("az login").closest("p")).toHaveTextContent("FOUNDRY_ENDPOINT");
  expect(screen.getByText(/worker isolation/)).toHaveTextContent("Run trusted SQL only.");
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  await waitFor(() => expect(trigger).toHaveFocus());
});

it("copies the runnable Python example and resets feedback on reopen", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText }, userAgent: navigator.userAgent });
  render(<SQLInstallDialog script={script} />);
  fireEvent.click(screen.getByRole("button", { name: "Install SQL functions" }));
  fireEvent.click(screen.getByRole("button", { name: "Copy Python" }));
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Complete Python script copied."));
  expect(writeText).toHaveBeenCalledExactlyOnceWith(script);
  fireEvent.click(screen.getByRole("button", { name: "Close SQL installation guide" }));
  fireEvent.click(screen.getByRole("button", { name: "Install SQL functions" }));
  expect(screen.getByRole("button", { name: "Copy Python" })).toBeEnabled();
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});

it("reports clipboard failure without removing the selectable example", async () => {
  vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn().mockRejectedValue(new Error("Denied")) }, userAgent: navigator.userAgent });
  render(<SQLInstallDialog script={script} />);
  fireEvent.click(screen.getByRole("button", { name: "Install SQL functions" }));
  fireEvent.click(screen.getByRole("button", { name: "Copy Python" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not copy.");
  expect(screen.getByLabelText("Complete DuckDB Python script")).toHaveTextContent("with md1_query(connection):");
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});
import { readFileSync } from "node:fs";
