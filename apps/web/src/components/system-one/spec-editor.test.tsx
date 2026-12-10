import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SpecEditor } from "./spec-editor";
import { specQuestions, type SpecFieldInput } from "@/lib/system-one-spec";

const defaults: SpecFieldInput[] = [{
  id: "quality", instructions: "Assess quality.",
  options: [{ label: "clear", description: "Clear." }, { label: "crowded", description: "Crowded." }],
}];
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function Editor({ disabled = false }: { disabled?: boolean }) {
  const [value, setValue] = useState(defaults);
  const [valid, setValid] = useState(true);
  return <><SpecEditor value={value} defaults={defaults} onChange={setValue} onValidityChange={setValid} disabled={disabled} /><button disabled={!valid}>Evaluate</button></>;
}

describe("SpecEditor", () => {
  it("renders Box as a distinct primitive without criteria and supports switching back", () => {
    function AllTypesEditor() {
      const [value, setValue] = useState(defaults);
      return <SpecEditor value={value} defaults={defaults} onChange={setValue}
        allowedTypes={["choice", "noul", "score", "box"]} />;
    }
    render(<AllTypesEditor />);
    const choiceIcon = document.querySelector(".spec-question-icon svg")?.outerHTML;
    fireEvent.change(screen.getByLabelText("Question 1 type"), { target: { value: "box" } });
    expect(document.querySelector(".spec-field-box .spec-type")).toHaveTextContent("Box");
    expect(document.querySelector(".spec-question-icon svg")?.outerHTML).not.toEqual(choiceIcon);
    expect(screen.getByText(/top, bottom, left, and right/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Question 1 option 1 label")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add option" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Code" }));
    expect(JSON.parse((screen.getByRole("textbox", { name: "Questions JSON" }) as HTMLTextAreaElement).value)).toEqual({
      questions: { quality: { type: "box", instructions: "Assess quality." } },
    });
    fireEvent.click(screen.getByRole("tab", { name: "Editor" }));
    fireEvent.change(screen.getByLabelText("Question 1 type"), { target: { value: "choice" } });
    expect(screen.getByLabelText("Question 1 option 1 label")).toBeInTheDocument();
  });

  it("does not offer or accept Box on deployments that support only scalar questions", () => {
    render(<Editor />);
    expect(screen.queryByRole("option", { name: "Box" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Code" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Questions JSON" }), { target: { value: JSON.stringify({
      questions: { region: { type: "box", instructions: "Find a cup in `photo`." } },
    }) } });
    expect(screen.getByRole("alert")).toHaveTextContent("supports only Choice, Noul, Score");
    expect(screen.getByRole("button", { name: "Evaluate" })).toBeDisabled();
  });
  it("uses question IDs as headings and API keys without a separate display name", () => {
    render(<Editor />);
    expect(screen.getByRole("heading", { name: "Typed Questions" })).toBeInTheDocument();
    expect(screen.queryByText("Display name")).not.toBeInTheDocument();
    expect(document.querySelector(".spec-field summary strong")).toHaveTextContent("quality");
    fireEvent.change(screen.getByLabelText("Question 1 ID"), { target: { value: "quality-check" } });
    expect(document.querySelector(".spec-field summary strong")).toHaveTextContent("quality-check");
    fireEvent.click(screen.getByRole("tab", { name: "Code" }));
    const json = JSON.parse((screen.getByRole("textbox", { name: "Questions JSON" }) as HTMLTextAreaElement).value);
    expect(Object.keys(json.questions)).toEqual(["quality-check"]);
    expect(json.questions["quality-check"]).not.toHaveProperty("name");
    fireEvent.click(screen.getByRole("tab", { name: "Editor" }));
    expect(screen.getByLabelText("Question 1 ID")).toHaveValue("quality-check");
  });

  it("gives Choice, Noul, and Score distinct icons and type classes", () => {
    render(<Editor />);
    const choiceIcon = document.querySelector(".spec-question-icon svg")?.outerHTML;
    expect(document.querySelector(".spec-field-choice .spec-type")).toHaveTextContent("Choice");
    fireEvent.change(screen.getByLabelText("Question 1 type"), { target: { value: "noul" } });
    const noulIcon = document.querySelector(".spec-question-icon svg")?.outerHTML;
    expect(document.querySelector(".spec-field-noul .spec-type")).toHaveTextContent("Noul");
    fireEvent.change(screen.getByLabelText("Question 1 type"), { target: { value: "score" } });
    const scoreIcon = document.querySelector(".spec-question-icon svg")?.outerHTML;
    expect(document.querySelector(".spec-field-score .spec-type")).toHaveTextContent("Score");
    expect(new Set([choiceIcon, noulIcon, scoreIcon]).size).toBe(3);
    expect(document.querySelector(".spec-question-icon svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("rejects unsupported display-name metadata in the native JSON editor", () => {
    render(<Editor />);
    fireEvent.click(screen.getByRole("tab", { name: "Code" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Questions JSON" }), { target: { value: JSON.stringify({
      questions: { quality: { type: "choice", name: "Display name", instructions: "Assess quality.", criteria: { low: "Poor.", high: "Good." } } },
    }) } });
    expect(screen.getByRole("alert")).toHaveTextContent("name");
    expect(screen.getByRole("button", { name: "Evaluate" })).toBeDisabled();
    expect(screen.getByRole("tab", { name: "Editor" })).toBeDisabled();
  });

  it("edits primitive types and renders their distinct input contracts", () => {
    render(<Editor />);
    fireEvent.change(screen.getByLabelText("Question 1 type"), { target: { value: "noul" } });
    expect(screen.getByLabelText("Question 1 option 1 label")).toHaveValue("true");
    expect(screen.getByLabelText("Question 1 option 2 label")).toHaveValue("false");
    expect(screen.queryByRole("button", { name: "Add option" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Question 1 type"), { target: { value: "score" } });
    expect(screen.getByLabelText("Question 1 option 1 label")).toHaveValue("0");
    fireEvent.click(screen.getByRole("button", { name: "Add option" }));
    expect(screen.getByLabelText("Question 1 option 3 label")).toHaveValue("2");
    fireEvent.click(screen.getByRole("button", { name: "Remove 1" }));
    expect(screen.getByLabelText("Question 1 option 2 label")).toHaveValue("1");
    expect(screen.getByText(/value from 0 to 1/)).toBeInTheDocument();
  });

  it("exports editable API JSON, blocks invalid drafts, and can restore defaults", () => {
    render(<Editor />);
    fireEvent.click(screen.getByRole("tab", { name: "Code" }));
    const code = screen.getByRole("textbox", { name: "Questions JSON" });
    expect(JSON.parse((code as HTMLTextAreaElement).value)).toEqual({ questions: specQuestions(defaults) });
    fireEvent.change(code, { target: { value: "{" } });
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Evaluate" })).toBeDisabled();
    expect(screen.getByRole("tab", { name: "Editor" })).toBeDisabled();
    fireEvent.change(code, { target: { value: JSON.stringify({ questions: {
      quality: { type: "score", instructions: "Assess quality.", criteria: ["Low.", "High."] },
    } }) } });
    expect(screen.getByRole("button", { name: "Evaluate" })).toBeEnabled();
    fireEvent.click(screen.getByRole("tab", { name: "Editor" }));
    expect(screen.getByLabelText("Question 1 type")).toHaveValue("score");
    fireEvent.click(screen.getByRole("button", { name: "Reset defaults" }));
    expect(screen.getByText("Default questions")).toBeInTheDocument();
  });

  it("does not bypass application-owned primitive locks through JSON", () => {
    render(<SpecEditor value={defaults} defaults={defaults} onChange={vi.fn()} locks={{ quality: { type: "choice", options: true } }} />);
    fireEvent.click(screen.getByRole("tab", { name: "Code" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Questions JSON" }), { target: { value: JSON.stringify({
      questions: { quality: { type: "noul", instructions: "Condition?", criteria: { true: "Yes.", false: "No." } } },
    }) } });
    expect(screen.getByRole("alert")).toHaveTextContent("quality must remain a choice");
  });

  it("keeps JSON selectable during execution but disallows edits", () => {
    render(<Editor disabled />);
    expect(screen.getByLabelText("Question 1 ID")).toBeDisabled();
    fireEvent.click(screen.getByRole("tab", { name: "Code" }));
    expect(screen.getByRole("textbox", { name: "Questions JSON" })).toHaveAttribute("readonly");
  });
});
