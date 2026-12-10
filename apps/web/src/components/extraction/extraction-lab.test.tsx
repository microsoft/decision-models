import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ExtractionFields } from "@/lib/extraction";
import { ExtractionLab } from "./extraction-lab";

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal("FileReader", class {
    result = "data:image/png;base64,eA==";
    onload: (() => void) | null = null;
    readAsDataURL() { this.onload?.(); }
  });
  vi.stubGlobal("Image", class {
    naturalWidth = 640; naturalHeight = 900;
    onload: (() => void) | null = null;
    set src(_value: string) { this.onload?.(); }
  });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

function response(body: { state: string; images: string[]; fields: ExtractionFields }, truncated = false) {
  return {
    model: "pi-typed-t2-preview", latency_ms: 430, round_trip_ms: 850, truncated, usage: { passes: 3 },
    answers: Object.fromEntries(Object.entries(body.fields).map(([name, field]) => {
      const value = field.type === "text" ? body.images.length ? null : "4471"
        : field.type === "number" || field.type === "duration" ? 14.5 : field.type === "list" ? [] : "2026-10-31";
      return [name, {
        type: field.type, value, p_null: .01, confidence: .98,
        ...(field.type === "text" ? body.images.length
          ? { guess: "HARBOR CAFE", source: "image:1" }
          : { source: "state", span: [body.state.indexOf("4471"), body.state.indexOf("4471") + 4] } : {}),
      }];
    })),
  };
}

function mockFetch(truncated = false) {
  const fetchMock = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    if (String(url).startsWith("/datasets/")) return new Response(new Blob(["image"], { type: "image/png" }));
    return Response.json(response(JSON.parse(String(init?.body)), truncated));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

it("shows the standalone three-pane editor, corpus, and native fields without decision criteria", () => {
  render(<ExtractionLab />);
  expect(screen.getByLabelText("Feature status: Preview")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Extraction Fields" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Source & extracted fields" })).toBeInTheDocument();
  expect(screen.getAllByRole("button", { name: /^Select / })).toHaveLength(6);
  expect(screen.getByLabelText("Field 1 type")).toHaveValue("text");
  expect(screen.getByLabelText("Field 3 unit")).toHaveValue("g");
  expect(screen.queryByRole("button", { name: "Add option" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Extract fields" })).toBeEnabled();
});

it("sends native field JSON unchanged, blocks invalid drafts and resets to defaults", async () => {
  const fetchMock = mockFetch();
  render(<ExtractionLab />);
  fireEvent.click(screen.getByRole("tab", { name: "Code" }));
  const code = screen.getByRole("textbox", { name: "Fields JSON" });
  fireEvent.change(code, { target: { value: "{" } });
  expect(screen.getByRole("button", { name: "Extract fields" })).toBeDisabled();
  expect(screen.getByRole("alert")).toBeInTheDocument();
  const fields = { package_weight: { type: "number", unit: "g", integer: true } };
  fireEvent.change(code, { target: { value: JSON.stringify({ fields }) } });
  fireEvent.click(screen.getByRole("button", { name: "Extract fields" }));
  await screen.findByText("pi-typed-t2-preview");
  expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body)).fields).toEqual(fields);
  fireEvent.change(code, { target: { value: "{" } });
  expect(screen.queryByText("pi-typed-t2-preview")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Reset defaults" }));
  expect(screen.queryByText("pi-typed-t2-preview")).not.toBeInTheDocument();
  expect(JSON.parse((code as HTMLTextAreaElement).value).fields).toHaveProperty("order_number");
});

it("clears incompatible field options when changing types", () => {
  render(<ExtractionLab />);
  fireEvent.change(screen.getByLabelText("Field 3 type"), { target: { value: "list" } });
  expect(screen.getByLabelText("Field 3 items")).toHaveValue("text");
  expect(screen.queryByLabelText("Field 3 unit")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Extract fields" })).toBeEnabled();
  fireEvent.change(screen.getByLabelText("Field 3 items"), { target: { value: "number" } });
  fireEvent.change(screen.getByLabelText("Field 3 decimals"), { target: { value: "2" } });
  fireEvent.click(screen.getByRole("tab", { name: "Code" }));
  const native = JSON.parse((screen.getByRole("textbox", { name: "Fields JSON" }) as HTMLTextAreaElement).value);
  expect(native.fields.weight_g).toEqual({ type: "list", items: "number", decimals: 2, instructions: "Package weight" });
});

it("preserves image transcription guesses, warns on truncation, and sends all four images in order", async () => {
  const fetchMock = mockFetch(true);
  render(<ExtractionLab />);
  fireEvent.click(screen.getByRole("button", { name: "Select Cafe receipt" }));
  fireEvent.click(screen.getByRole("button", { name: "Extract fields" }));
  await screen.findByText("HARBOR CAFE");
  expect(screen.getByText("Image transcription · guess only; value is null")).toBeInTheDocument();
  expect(screen.getByRole("alert")).toHaveTextContent("truncated evidence");
  fireEvent.click(screen.getByRole("button", { name: "Select Four-receipt expense packet" }));
  expect(screen.queryByText("pi-typed-t2-preview")).not.toBeInTheDocument();
  expect(screen.getAllByRole("button", { name: /^View image/ })).toHaveLength(4);
  expect(screen.getByRole("button", { name: "Add images (4/4)" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Extract fields" }));
  await screen.findByText("pi-typed-t2-preview");
  const apiCalls = fetchMock.mock.calls.filter(([url]) => String(url).startsWith("/api/backend/"));
  const packet = JSON.parse(String(apiCalls[1][1]?.body));
  expect(packet.images).toHaveLength(4);
  expect(packet.images.every((image: string) => image.startsWith("data:image/png;base64,"))).toBe(true);
});

it("shows source spans and clears stale results on source and reference-date edits", async () => {
  mockFetch();
  render(<ExtractionLab />);
  fireEvent.click(screen.getByRole("button", { name: "Extract fields" }));
  await screen.findByText("pi-typed-t2-preview");
  fireEvent.click(screen.getAllByRole("button", { name: /state · characters/ })[0]);
  expect(screen.getByRole("region", { name: "Source excerpt" })).toHaveTextContent("4471");
  fireEvent.change(screen.getByLabelText("Reference date"), { target: { value: "2026-11-01" } });
  expect(screen.queryByText("pi-typed-t2-preview")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Extract fields" }));
  await screen.findByText("pi-typed-t2-preview");
  fireEvent.change(screen.getByLabelText("Source text"), { target: { value: "" } });
  expect(screen.queryByText("pi-typed-t2-preview")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Extract fields" })).toBeDisabled();
});

it("validates uploads and prevents a fifth image", async () => {
  render(<ExtractionLab />);
  const upload = screen.getByLabelText("Upload extraction images");
  fireEvent.change(upload, { target: { files: [new File(["x"], "bad.gif", { type: "image/gif" })] } });
  expect(screen.getByRole("alert")).toHaveTextContent("PNG, JPEG, or WebP");
  fireEvent.change(upload, { target: { files: Array.from({ length: 4 }, (_, i) => new File(["x"], `demo-${i}.png`, { type: "image/png" })) } });
  await waitFor(() => expect(screen.getAllByRole("button", { name: /^View image/ })).toHaveLength(4));
  fireEvent.change(upload, { target: { files: [new File(["x"], "fifth.png", { type: "image/png" })] } });
  expect(screen.getByRole("alert")).toHaveTextContent("at most four");
  fireEvent.click(screen.getByRole("button", { name: "Remove image 1" }));
  expect(screen.getAllByRole("button", { name: /^View image/ })).toHaveLength(3);
});

it("locks source, fields, corpus and uploads during the request and surfaces transport errors", async () => {
  let rejectRequest: (error: Error) => void = () => { throw new Error("Request not initialized"); };
  vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((_resolve, reject) => { rejectRequest = reject; })));
  render(<ExtractionLab />);
  fireEvent.click(screen.getByRole("button", { name: "Extract fields" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Extracting..." })).toBeDisabled());
  expect(screen.getByLabelText("Source text")).toBeDisabled();
  expect(screen.getByLabelText("Field 1 name")).toBeDisabled();
  expect(screen.getByRole("button", { name: "Select Cafe receipt" })).toBeDisabled();
  expect(screen.getByLabelText("Upload extraction images")).toBeDisabled();
  rejectRequest(new Error("Offline"));
  expect(await screen.findByRole("alert")).toHaveTextContent("Cannot reach the backend");
  expect(screen.queryByText("pi-typed-t2-preview")).not.toBeInTheDocument();
});
