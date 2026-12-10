import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ImageClassifierLab } from "./image-classifier-lab";

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  Object.defineProperty(Element.prototype, "scrollIntoView", { configurable: true, value: vi.fn() });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); window.history.replaceState(null, "", "/"); });

function upload() {
  vi.stubGlobal("FileReader", class {
    result = "data:image/png;base64,aW1hZ2U=";
    onload: (() => void) | null = null;
    readAsDataURL() { this.onload?.(); }
  });
  fireEvent.change(document.querySelector('input[type="file"]')!, {
    target: { files: [new File(["image"], "test.png", { type: "image/png" })] },
  });
}

it("keeps three panes and the local slide corpus with one MD1 result panel", () => {
  render(<ImageClassifierLab />);
  expect(screen.getByRole("region", { name: "MD1 evaluation" })).toBeInTheDocument();
  expect(document.querySelectorAll(".image-result-panel")).toHaveLength(1);
  expect(screen.queryByRole("combobox", { name: "Left model" })).not.toBeInTheDocument();
  expect(screen.queryByRole("combobox", { name: "Right model" })).not.toBeInTheDocument();
  expect(screen.queryByText("Jev")).not.toBeInTheDocument();
  expect(screen.queryByText("GPT-5.6 Sol")).not.toBeInTheDocument();
  expect(screen.getByRole("separator", { name: "Resize corpus selector" })).toBeInTheDocument();
  const uploadButton = screen.getByRole("button", { name: "Upload image" });
  expect(uploadButton.closest(".playground-pane-heading")).toBeNull();
  expect(uploadButton.closest(".playground-scroll")).not.toBeNull();
  const useCaseSelector = screen.getByRole("combobox", { name: "Use case" });
  expect(useCaseSelector.closest(".playground-pane-heading")).toContainElement(screen.getByRole("heading", { name: "Corpus" }));
  const fileInput = document.querySelector<HTMLInputElement>('input[type="file"]')!;
  const openPicker = vi.spyOn(fileInput, "click");
  fireEvent.click(uploadButton);
  expect(openPicker).toHaveBeenCalledOnce();
  openPicker.mockRestore();
  expect(screen.getAllByRole("button", { name: /Variant \d$/ })).toHaveLength(18);
  fireEvent.click(screen.getByRole("button", { name: "Select Q3 board review Slide 3 Variant 3" }));
  expect(screen.getByText("Q3 board review · Slide 3 · Variant 3")).toBeInTheDocument();
  expect(screen.getByText("Unlabeled source variant")).toBeInTheDocument();
});

it("sends editable mixed-type questions only to MD1 and renders their numeric semantics", async () => {
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json({
    results: [
      { id: "condition", name: "condition", type: "noul", value: 0.8 },
      { id: "quality", name: "quality", type: "score", value: 1.5, max: 2 },
    ], usage: { input_tokens: 100, output_tokens: 3 },
  }));
  vi.stubGlobal("fetch", fetchMock);
  render(<ImageClassifierLab />);
  upload();
  fireEvent.click(screen.getByRole("tab", { name: "Code" }));
  const questions = {
    condition: { type: "noul", instructions: "Is the title clipped?", criteria: { true: "Clipped.", false: "Not clipped." } },
    quality: { type: "score", instructions: "How legible?", criteria: ["Low.", "Medium.", "High."] },
  };
  fireEvent.change(screen.getByRole("textbox", { name: "Questions JSON" }), { target: { value: JSON.stringify({ questions }) } });
  fireEvent.click(screen.getByRole("button", { name: "Run" }));
  await screen.findByText("1.50 / 2");
  expect(screen.getByText("80% yes")).toBeInTheDocument();
  expect(screen.getByText(/not a probability/)).toBeInTheDocument();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [url, init] = fetchMock.mock.calls[0];
  expect(String(url)).toBe("/api/backend/image-classifier/classify");
  expect(JSON.parse(String(init?.body)).questions).toEqual(questions);
});

it("blocks edits during the single call and restores browsing when it finishes", async () => {
  let finish!: (response: Response) => void;
  const fetchMock = vi.fn<typeof fetch>(() => new Promise<Response>(resolve => { finish = resolve; }));
  vi.stubGlobal("fetch", fetchMock);
  render(<ImageClassifierLab />);
  upload();
  fireEvent.click(screen.getByRole("button", { name: "Run" }));
  await waitFor(() => expect(finish).toBeDefined());
  expect(screen.getByRole("combobox", { name: "Use case" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Upload image" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Select Q3 board review Slide 1 Variant 1" })).toBeDisabled();
  await act(async () => finish(Response.json({
    results: [{ id: "spatial-integrity", name: "Spatial integrity", label: "clear", confidence: 0.9 }],
    usage: { input_tokens: 295, output_tokens: 1 },
  })));
  expect(screen.getByText("Latency")).toBeInTheDocument();
  expect(screen.getByText("90%")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Upload image" })).toBeEnabled();
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("preserves editable dimensions and local use-case switching", async () => {
  render(<ImageClassifierLab />);
  expect(screen.getByLabelText("Feature status: GA")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Add question" }));
  expect(screen.getByDisplayValue("new-question-6")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Remove new-question-6" }));
  expect(screen.queryByDisplayValue("new-question-6")).not.toBeInTheDocument();
  fireEvent.keyDown(screen.getByRole("combobox", { name: "Use case" }), { key: "ArrowDown" });
  fireEvent.click(await screen.findByRole("option", { name: "Bounding boxes" }));
  expect(screen.getByLabelText("Feature status: Preview")).toBeInTheDocument();
  expect(screen.queryByLabelText("Feature status: GA")).not.toBeInTheDocument();
  fireEvent.keyDown(screen.getByRole("combobox", { name: "Use case" }), { key: "ArrowDown" });
  fireEvent.click(await screen.findByRole("option", { name: "Garment classification" }));
  expect(screen.getAllByLabelText(/^Question \d+ ID$/)).toHaveLength(1);
  expect(screen.getByRole("region", { name: "Fashion-MNIST" })).toBeInTheDocument();
  expect(screen.getByLabelText("Feature status: GA")).toBeInTheDocument();
  expect(screen.queryByLabelText("Feature status: Preview")).not.toBeInTheDocument();
});

it("surfaces invalid uploads without replacing the selected image", () => {
  render(<ImageClassifierLab />);
  fireEvent.change(document.querySelector('input[type="file"]')!, {
    target: { files: [new File(["text"], "invalid.txt", { type: "text/plain" })] },
  });
  expect(screen.getByRole("alert")).toHaveTextContent("Choose a PNG, JPEG, or WebP image.");
  expect(screen.getByText("Q3 board review · Slide 1 · Variant 1")).toBeInTheDocument();
});
