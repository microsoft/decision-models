import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi, type Mock } from "vitest";
import { mealKeys, type MacroPrediction, type MacroProfile } from "@playgrounds/image_classifier/frontend/food-profiler/macro-predictor";
import { ImageClassifierLab } from "@playgrounds/image_classifier/frontend/image-classifier-lab";

const image = "data:image/png;base64,aW1hZ2U=";
const profile: MacroProfile = {
  version: "meal-profile-v1", benchmark_version: "nutrition5k-macro-v1",
  model: "mock-vision", configured: true,
  source: {
    name: "Nutrition5k", url: "https://github.com/google-research-datasets/Nutrition5k",
    license: "CC BY 4.0", license_url: "https://creativecommons.org/licenses/by/4.0/",
    attribution: "Nutrition5k authors", description: "Real cafeteria meals.", metadata_sha256: {},
  },
  policy: { classification_threshold: 0.6 },
  dimensions: mealKeys.map(id => ({
    id, title: id, type: "choice", instructions: `Judge ${id}.`,
    criteria: { high: "High", unknown: "Unclear" },
  })),
  samples: ["plate-01", "plate-02"].map(id => ({
    id, name: id, dish_id: `dish_${id}`, split: "development",
    image_url: "https://example.org/photo.png", image_sha256: "image-hash",
    thumbnail: "data:image/jpeg;base64,dGh1bWJuYWls",
  })),
};
function judgment(label: string) {
  return { label, selected_label: label, selected_probability: 0.9,
    probabilities: { [label]: 0.9, unknown: 0.1 }, reason: null };
}
const prediction: MacroPrediction = {
  version: profile.version, model: profile.model, endpoint_host: "example.invalid",
  image_sha256: "image-hash", policy: profile.policy, status: "profiled",
  assessments: {
    content: judgment("food"), portion: judgment("medium"), protein: judgment("high"),
    carbs: judgment("low"), fat: judgment("medium"), vegetarian: judgment("compatible"),
    vegan: judgment("compatible"), keto_style: judgment("unknown"),
  },
  warnings: ["Dietary appearance is not certification."],
  input_tokens: null, output_tokens: null, elapsed_ms: 500,
  calls: [{ phase: "profile", state: {}, questions: {}, answers: {}, usage: {}, elapsed_ms: 100 }],
};
let fetchMock: Mock<(url: string, init?: RequestInit) => Promise<Response>>;
beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const path = url.replace("/api/backend/macro-predictor/", "");
    if (path === "profile") return Response.json(profile);
    const body = JSON.parse(String(init?.body));
    if (path === "sample") return Response.json({ id: body.sample_id, image });
    if (path === "classify") return Response.json(prediction);
    if (path === "reference") return Response.json({
      id: body.sample_id, reference: { grams: 100,
        nutrients: { calories: 100, protein_g: 10, carbs_g: 5, fat_g: 4 }, ingredients: [] },
    });
    throw new Error(`Unexpected endpoint: ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});
async function ready() {
  render(<ImageClassifierLab initialUseCase="food" />);
  await waitFor(() => expect(screen.getByRole("button", { name: "Profile with Pi" })).toBeEnabled());
}

it("browses photos without predictions, ingredient inventory or automatic reference disclosure", async () => {
  await ready();
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Microsoft-Decision-1 / Multimodal");
  expect(screen.getAllByRole("banner")).toHaveLength(1);
  expect(screen.getByRole("combobox", { name: "Use case" })).toHaveTextContent("Food profiling");
  const useCaseSelector = screen.getByRole("combobox", { name: "Use case" });
  expect(useCaseSelector.closest(".playground-pane-heading")).toContainElement(screen.getByRole("heading", { name: "Corpus" }));
  expect(screen.getByRole("banner")).not.toContainElement(useCaseSelector);
  const panels = document.querySelectorAll<HTMLElement>("[data-panel]");
  expect(panels).toHaveLength(3);
  expect(within(panels[0]).getByRole("region", { name: "Typed Questions" })).toBeInTheDocument();
  expect(within(panels[1]).getByRole("region", { name: "Visual meal profile" })).toBeInTheDocument();
  expect(within(panels[2]).getByRole("region", { name: "Corpus" })).toBeInTheDocument();
  expect(within(panels[2]).getByRole("button", { name: /plate-02/ })).toBeInTheDocument();
  const corpus = within(panels[2]).getByRole("region", { name: "Corpus" });
  expect(corpus.querySelector(".playground-count")).toHaveTextContent("2");
  expect(within(corpus).getByRole("button", { name: "Upload image" })).toHaveClass("image-upload");
  expect(corpus.querySelector(".image-corpus-grid")).toBeInTheDocument();
  expect(corpus.querySelectorAll(".image-corpus-grid img")).toHaveLength(2);
  expect(within(corpus).getByRole("button", { name: "Select plate-01" })).toHaveClass("selected");
  expect(within(corpus).getByRole("button", { name: "Select plate-02" })).toHaveAttribute("aria-pressed", "false");
  expect(corpus.querySelector("img")).toHaveAttribute("src", profile.samples[0].thumbnail);
  expect(corpus.querySelector(".macro-samples")).not.toBeInTheDocument();
  expect(screen.getByRole("separator", { name: "Resize Typed Questions" })).toBeInTheDocument();
  expect(screen.getByRole("separator", { name: "Resize corpus selector" })).toBeInTheDocument();
  expect(screen.getAllByLabelText(/^Question \d+ ID$/)).toHaveLength(8);
  expect(fetchMock.mock.calls.every(([url]) => !url.endsWith("/classify") && !url.endsWith("/reference"))).toBe(true);
  expect(screen.queryByText(/supported foods/)).not.toBeInTheDocument();
  expect(screen.getByText(/not grams or percentage/)).toBeInTheDocument();
});

it("sends only the photo selector and classification policy and shows eight qualitative fields", async () => {
  await ready();
  fireEvent.click(screen.getByRole("button", { name: "Profile with Pi" }));
  await screen.findByRole("heading", { name: "Meal profile" });
  const call = fetchMock.mock.calls.find(([url]) => url.endsWith("/classify"));
  expect(JSON.parse(String(call?.[1]?.body))).toEqual({ sample_id: "plate-01", policy: profile.policy });
  expect(within(screen.getByRole("article", { name: "protein" })).getByText("High")).toBeInTheDocument();
  expect(screen.getAllByRole("article")).toHaveLength(8);
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
  expect(screen.getByText("Dietary appearance is not certification.")).toBeInTheDocument();
  fireEvent.click(screen.getByText("Inspect typed call & evidence"));
  expect(screen.getByText(/input tokens: unknown/)).toBeInTheDocument();
});

it("retains unclear fields independently and exposes why a judgment was withheld", async () => {
  const original = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation(async (url, init) => url.endsWith("/classify")
    ? Response.json({ ...prediction, status: "partial", assessments: { ...prediction.assessments,
      fat: { ...judgment("medium"), label: "unknown", reason: "low_probability" },
    } }) : original(url, init));
  await ready();
  fireEvent.click(screen.getByRole("button", { name: "Profile with Pi" }));
  const fat = await screen.findByRole("article", { name: "fat" });
  expect(within(fat).getByText("Unclear")).toBeInTheDocument();
  expect(within(fat).getByText("low probability")).toBeInTheDocument();
  expect(within(screen.getByRole("article", { name: "protein" })).getByText("High")).toBeInTheDocument();
});

it("clears stale predictions on photo and policy changes", async () => {
  await ready();
  fireEvent.click(screen.getByRole("button", { name: "Profile with Pi" }));
  await screen.findByRole("heading", { name: "Meal profile" });
  fireEvent.click(screen.getByText("Classification policy"));
  fireEvent.change(screen.getByRole("slider", { name: "Classification probability gate" }), { target: { value: "0.8" } });
  expect(screen.queryByRole("heading", { name: "Meal profile" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Profile with Pi" }));
  await screen.findByRole("heading", { name: "Meal profile" });
  fireEvent.click(screen.getByRole("button", { name: /plate-02/ }));
  expect(screen.queryByRole("heading", { name: "Meal profile" })).not.toBeInTheDocument();
});

it("keeps offline source disclosure separate from inference", async () => {
  const original = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation(async (url, init) => url.endsWith("/profile")
    ? Response.json({ ...profile, configured: false }) : original(url, init));
  render(<ImageClassifierLab initialUseCase="food" />);
  expect(await screen.findByText(/Foundry is not configured\. Set FOUNDRY_ENDPOINT and FOUNDRY_DEPLOYMENT/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Profile with Pi" })).toBeDisabled();
  fireEvent.click(screen.getByText("Offline source records"));
  fireEvent.click(screen.getByRole("button", { name: "Reveal source records" }));
  expect(await screen.findByText(/"calories": 100/)).toBeInTheDocument();
  expect(fetchMock.mock.calls.every(([url]) => !url.endsWith("/classify"))).toBe(true);
});

it("surfaces model errors rather than showing a successful profile", async () => {
  const original = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation(async (url, init) => url.endsWith("/classify")
    ? Response.json({ detail: "Image endpoint unavailable" }, { status: 503 }) : original(url, init));
  await ready();
  fireEvent.click(screen.getByRole("button", { name: "Profile with Pi" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Image endpoint unavailable");
  expect(screen.queryByRole("heading", { name: "Meal profile" })).not.toBeInTheDocument();
});

it("validates upload type before reading or classifying", async () => {
  await ready();
  fireEvent.change(screen.getByLabelText("Upload food or drink photo"), {
    target: { files: [new File(["not image"], "bad.txt", { type: "text/plain" })] },
  });
  expect(await screen.findByRole("alert")).toHaveTextContent("Choose a PNG");
  expect(fetchMock.mock.calls.every(([url]) => !url.endsWith("/classify"))).toBe(true);
});

it("switches between multimodal use cases without automatic inference", async () => {
  Object.defineProperty(Element.prototype, "scrollIntoView", {
    configurable: true,
    value: vi.fn(),
  });
  render(<ImageClassifierLab />);
  fireEvent.keyDown(screen.getByRole("combobox", { name: "Use case" }), { key: "ArrowDown" });
  fireEvent.click(await screen.findByRole("option", { name: "Food profiling" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Profile with Pi" })).toBeEnabled());
  expect(new URL(window.location.href).searchParams.get("useCase")).toBe("food");
  expect(screen.getAllByRole("banner")).toHaveLength(1);
  expect(fetchMock.mock.calls.every(([url]) => !url.endsWith("/classify") && !url.endsWith("/reference"))).toBe(true);

  fireEvent.keyDown(screen.getByRole("combobox", { name: "Use case" }), { key: "ArrowDown" });
  fireEvent.click(await screen.findByRole("option", { name: "Garment classification" }));
  expect(screen.getByRole("combobox", { name: "Use case" })).toHaveTextContent("Garment classification");
  expect(screen.getByRole("button", { name: "Run" })).toBeEnabled();
  expect(screen.getByRole("region", { name: "Typed Questions" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Profile with Pi" })).not.toBeInTheDocument();
  expect(new URL(window.location.href).searchParams.get("useCase")).toBe("fashion");
});

it("locks the shared use-case selector until food inference finishes", async () => {
  const original = fetchMock.getMockImplementation()!;
  let finish!: (response: Response) => void;
  fetchMock.mockImplementation((url, init) => url.endsWith("/classify")
    ? new Promise<Response>(resolve => { finish = resolve; }) : original(url, init));
  await ready();
  fireEvent.click(screen.getByRole("button", { name: "Profile with Pi" }));
  expect(screen.getByRole("combobox", { name: "Use case" })).toBeDisabled();
  expect(screen.getByRole("textbox", { name: "Question 1 instructions" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Upload image" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Select plate-02" })).toBeDisabled();
  finish(Response.json(prediction));
  await screen.findByRole("heading", { name: "Meal profile" });
  expect(screen.getByRole("combobox", { name: "Use case" })).toBeEnabled();
});

it("submits edited food questions, clears stale results and restores the calibrated defaults", async () => {
  await ready();
  expect(screen.getByLabelText("Question 1 ID")).toBeDisabled();
  expect(screen.getByLabelText("Question 1 option 1 label")).toBeDisabled();
  expect(screen.getByRole("button", { name: "Add question" })).toBeDisabled();
  const instructions = screen.getByRole("textbox", { name: "Question 1 instructions" });
  fireEvent.change(instructions, { target: { value: "Classify only the visible food or drink." } });
  expect(screen.getByText("Custom questions")).toBeInTheDocument();
  expect(screen.getByText(/Custom wording is not covered/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Profile with Pi" }));
  await screen.findByRole("heading", { name: "Meal profile" });
  const call = fetchMock.mock.calls.find(([url]) => url.endsWith("/classify"));
  const body = JSON.parse(String(call?.[1]?.body));
  expect(Object.keys(body.questions)).toEqual([...mealKeys]);
  expect(body.questions.content.instructions).toBe("Classify only the visible food or drink.");
  expect(body.questions.content.criteria).toEqual(profile.dimensions[0].criteria);
  expect(body.policy).toEqual(profile.policy);
  fireEvent.change(instructions, { target: { value: "Updated visible-evidence wording." } });
  expect(screen.queryByRole("heading", { name: "Meal profile" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Reset defaults" }));
  expect(screen.getByText("Default questions")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Profile with Pi" }));
  await screen.findByRole("heading", { name: "Meal profile" });
  const calls = fetchMock.mock.calls.filter(([url]) => url.endsWith("/classify"));
  expect(JSON.parse(String(calls[1][1]?.body)).questions).toBeUndefined();
});

it("blocks inference for invalid question JSON and code edits that remove a required food dimension", async () => {
  await ready();
  fireEvent.click(screen.getByRole("tab", { name: "Code" }));
  const editor = screen.getByRole("textbox", { name: "Questions JSON" });
  fireEvent.change(editor, { target: { value: "{" } });
  expect(screen.getByRole("alert")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Profile with Pi" })).toBeDisabled();
  fireEvent.change(editor, { target: { value: JSON.stringify({ questions: {
    protein: { type: "choice", instructions: "Judge protein.", criteria: { high: "High", unknown: "Unclear" } },
  } }) } });
  expect(screen.getByRole("alert")).toHaveTextContent("content must remain a choice question");
  expect(screen.getByRole("button", { name: "Profile with Pi" })).toBeDisabled();
  expect(fetchMock.mock.calls.every(([url]) => !url.endsWith("/classify"))).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Reset defaults" }));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Profile with Pi" })).toBeEnabled();
});
