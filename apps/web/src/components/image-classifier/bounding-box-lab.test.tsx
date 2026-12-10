import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { boxFields, boxSamples, boxSchema, boxStyle } from "@/lib/bounding-boxes";
import { specQuestions, systemOneSpecSchema } from "@/lib/system-one-spec";
import { ImageClassifierLab } from "./image-classifier-lab";

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  vi.stubGlobal("FileReader", class {
    result = "data:image/png;base64,aW1hZ2U=";
    onload: (() => void) | null = null;
    readAsDataURL() { this.onload?.(); }
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

function mockFetch(invalid = false) {
  const fetchMock = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    if (String(url).startsWith("/datasets/")) return new Response(new Blob(["image"]));
    const body = JSON.parse(String(init?.body));
    return Response.json({
      model: "jelly-vl-box-preview", usage: { input_tokens: 300 }, latency_ms: 650,
      results: Object.entries(body.questions as Record<string, { instructions: string }>).map(([id, question]) => ({
        id, target: question.instructions, type: "box", confidence: 0.0217,
        box: { top: 0.1, bottom: invalid ? 1.5 : 0.8, left: 0.2, right: 0.6 },
      })),
    });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

it("uses descriptive target IDs for every corpus and for uploads", () => {
  const expected = [
    ["open-notebook", "coffee-cup", "phone"],
    ["white-shipping-label", "barcode", "fragile-sticker"],
    ["handwritten-signature", "total-due-amount", "invoice-number"],
    ["export-csv-button", "weekly-orders-chart", "revenue-card"],
  ];
  boxSamples.forEach((sample, index) => {
    const fields = boxFields(sample.targets);
    expect(fields.map(field => field.id)).toEqual(expected[index]);
    expect(systemOneSpecSchema.safeParse(fields).success).toBe(true);
    expect(Object.keys(specQuestions(fields))).toEqual(expected[index]);
  });
  expect(boxFields(["the main object"])[0].id).toBe("main-object");
});

it("renders boxes only after the actual route responds, toggles them, and clears stale results", async () => {
  const fetchMock = mockFetch();
  render(<ImageClassifierLab initialUseCase="bounding-boxes" />);
  expect(screen.getByRole("combobox", { name: "Use case" })).toHaveTextContent("Bounding boxes");
  expect(screen.getAllByRole("button", { name: /^Select / })).toHaveLength(4);
  expect(Array.from(document.querySelectorAll(".spec-field summary strong"), item => item.textContent))
    .toEqual(["open-notebook", "coffee-cup", "phone"]);
  expect(screen.queryByRole("button", { name: /^Box: / })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Find bounding boxes" }));
  await waitFor(() => expect(screen.getAllByRole("button", { name: /^Box: / })).toHaveLength(3));
  expect(screen.getByRole("button", { name: "Box: Find the open notebook in `photo`." })).toHaveStyle({
    top: "10%", left: "20%", width: "40%", height: "70%",
  });
  expect(screen.getAllByText("Relative score: 0.0217 (uncalibrated)")).toHaveLength(3);
  const apiCall = fetchMock.mock.calls.find(([url]) => String(url).includes("/api/backend/"));
  expect(apiCall?.[0]).toBe("/api/backend/image-classifier/boxes");
  expect(JSON.parse(String(apiCall?.[1]?.body))).toEqual({
    image: "data:image/png;base64,aW1hZ2U=",
    questions: specQuestions(boxFields(["the open notebook", "the coffee cup", "the phone"])),
  });
  fireEvent.click(screen.getByRole("button", { name: "Hide Find the open notebook in `photo`." }));
  expect(screen.queryByRole("button", { name: "Box: Find the open notebook in `photo`." })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Show Find the open notebook in `photo`." }));
  expect(screen.getByRole("button", { name: "Box: Find the open notebook in `photo`." })).toBeInTheDocument();
  fireEvent.change(screen.getByRole("textbox", { name: "Question 1 instructions" }), { target: { value: "Find the pencil in `photo`." } });
  expect(screen.queryByRole("button", { name: /^Box: / })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Select Invoice" }));
  expect(screen.getByRole("textbox", { name: "Question 1 instructions" })).toHaveValue("Find the handwritten signature in `photo`.");
});

it("limits questions and prevents invalid targets", () => {
  render(<ImageClassifierLab initialUseCase="bounding-boxes" />);
  expect(screen.getByRole("heading", { name: "Typed Questions" })).toBeInTheDocument();
  expect(document.querySelectorAll(".spec-field-box")).toHaveLength(3);
  expect(screen.getByLabelText("Question 1 type")).toHaveValue("box");
  expect(screen.queryByRole("button", { name: "Add option" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Add question" }));
  expect(screen.getByRole("button", { name: "Add question" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Find bounding boxes" })).toBeEnabled();
  fireEvent.change(screen.getByRole("textbox", { name: "Question 4 instructions" }), { target: { value: "Find it in `wrong-image`." } });
  expect(screen.getByRole("button", { name: "Find bounding boxes" })).toBeDisabled();
});

it("sends edited native Box JSON including custom IDs unchanged and resets defaults", async () => {
  const fetchMock = mockFetch();
  render(<ImageClassifierLab initialUseCase="bounding-boxes" />);
  fireEvent.click(screen.getByRole("tab", { name: "Code" }));
  const questions = { pencil: { type: "box", instructions: "Locate the pencil in `photo`." } };
  fireEvent.change(screen.getByRole("textbox", { name: "Questions JSON" }), {
    target: { value: JSON.stringify({ questions }) },
  });
  fireEvent.click(screen.getByRole("button", { name: "Find bounding boxes" }));
  await screen.findByRole("button", { name: "Box: Locate the pencil in `photo`." });
  const apiCall = fetchMock.mock.calls.find(([url]) => String(url).includes("/api/backend/"));
  expect(JSON.parse(String(apiCall?.[1]?.body)).questions).toEqual(questions);
  fireEvent.click(screen.getByRole("button", { name: "Reset defaults" }));
  expect(screen.queryByRole("button", { name: /^Box: / })).not.toBeInTheDocument();
  const defaults = JSON.parse((screen.getByRole("textbox", { name: "Questions JSON" }) as HTMLTextAreaElement).value);
  expect(Object.keys(defaults.questions)).toEqual(["open-notebook", "coffee-cup", "phone"]);
});

it("blocks non-Box types, excessive questions and broken JSON before running", () => {
  render(<ImageClassifierLab initialUseCase="bounding-boxes" />);
  fireEvent.click(screen.getByRole("tab", { name: "Code" }));
  const code = screen.getByRole("textbox", { name: "Questions JSON" });
  for (const draft of [
    "{",
    JSON.stringify({ questions: { x: { type: "noul", instructions: "Condition?", criteria: { true: "Yes", false: "No" } } } }),
    JSON.stringify({ questions: specQuestions(boxFields(["one", "two", "three", "four", "five"])) }),
  ]) {
    fireEvent.change(code, { target: { value: draft } });
    expect(screen.getByRole("button", { name: "Find bounding boxes" })).toBeDisabled();
    expect(screen.getByRole("alert")).toBeInTheDocument();
  }
});

it("surfaces malformed boxes as errors rather than drawing them", async () => {
  mockFetch(true);
  render(<ImageClassifierLab initialUseCase="bounding-boxes" />);
  fireEvent.click(screen.getByRole("button", { name: "Find bounding boxes" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("invalid bounding-box response");
  expect(screen.queryByRole("button", { name: /^Box: / })).not.toBeInTheDocument();
});

it("maps normalized edges without mixing up axes and rejects reversed or out-of-range edges", () => {
  expect(boxStyle({ top: 0.25, bottom: 0.75, left: 0.125, right: 0.625 })).toEqual({
    top: "25%", left: "12.5%", width: "50%", height: "50%",
  });
  expect(boxSchema.safeParse({ top: 0.8, bottom: 0.2, left: 0, right: 1 }).success).toBe(false);
  expect(boxSchema.safeParse({ top: 0, bottom: 1, left: -0.1, right: 1 }).success).toBe(false);
});
