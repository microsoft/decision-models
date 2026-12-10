"use client";

import Image from "next/image";
import {
  Check, Columns3, ImagePlus, LoaderCircle, Play, ScanEye,
} from "lucide-react";
import { useRef, useState, type ChangeEvent } from "react";
import { Playground, PlaygroundPanels, PlaygroundPaneHeader } from "@/components/playground/playground";
import { Select } from "@/components/ui/select";
import { SpecEditor } from "@/components/system-one/spec-editor";
import { FoodProfilerLab } from "@/components/macro-predictor/macro-predictor-lab";
import { BoundingBoxLab } from "./bounding-box-lab";
import { CorpusPane, ImageCorpus } from "./image-corpus";
import { sameSpec, specQuestions } from "@/lib/system-one-spec";
import { piCallLatency, request } from "@/lib/backend";
import { primaryModelName } from "@/lib/model-branding";
import {
  classificationCriteriaSchema,
  defaultCriteria,
  fashionSamples,
  imageCallResponseSchema,
  imageUsageTokens,
  slideDecks,
  type ClassificationCriterion,
  type ImageCallResponse,
  type ImageLabel,
  type ImageModel,
  type ImageTask,
} from "@/lib/image-classifier";
import {
  computerUseEstimateRates,
  estimateUsageCostUsd,
} from "@/lib/computer-use/cost";

type Selection =
  | {
      kind: "sample";
      task: ImageTask;
      src: string;
      name: string;
      expected?: ImageLabel;
      corpusName: string;
    }
  | { kind: "upload"; task: ImageTask; src: string; name: string };
type LaneResult = ImageCallResponse & { latencyMs: number | undefined; costUsd: number | null };
type Results = { left: LaneResult | null; right: LaneResult | null };
type LaneKey = keyof Results;
type LaneState<T> = Record<LaneKey, T>;
type MultimodalUseCase = ImageTask | "food" | "bounding-boxes";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const EMPTY_RESULTS: Results = { left: null, right: null };
const IDLE_LANES: LaneState<boolean> = { left: false, right: false };
const NO_LANE_ERRORS: LaneState<string> = { left: "", right: "" };
const USE_CASE_OPTIONS = [
  { value: "fashion", label: "Garment classification" },
  { value: "slide-quality", label: "Presentation slide quality" },
  { value: "food", label: "Food profiling" },
  { value: "bounding-boxes", label: "Bounding boxes" },
];
const FIRST_SLIDE_VARIANT = slideDecks[0].slides[0].variants[0];

function initialSelection(task: ImageTask): Selection {
  if (task === "fashion") {
    const sample = fashionSamples[0];
    return {
      kind: "sample", task, src: sample.src, name: sample.name,
      expected: sample.label, corpusName: "Fashion-MNIST test corpus",
    };
  }
  return {
    kind: "sample", task, src: FIRST_SLIDE_VARIANT.src,
    name: `${slideDecks[0].name} · Slide 1 · ${FIRST_SLIDE_VARIANT.name}`,
    corpusName: slideDecks[0].sourceName,
  };
}

export function ImageClassifierLab({ initialUseCase = "slide-quality" }: {
  initialUseCase?: MultimodalUseCase;
}) {
  const [useCase, setUseCase] = useState<MultimodalUseCase>(initialUseCase);
  const task = useCase === "food" || useCase === "bounding-boxes" ? "slide-quality" : useCase;
  const [criteriaByTask, setCriteriaByTask] = useState<Record<ImageTask, ClassificationCriterion[]>>({
    fashion: cloneCriteria(defaultCriteria.fashion),
    "slide-quality": cloneCriteria(defaultCriteria["slide-quality"]),
  });
  const [selection, setSelection] = useState<Selection>(() => initialSelection(task));
  const [results, setResults] = useState<Results>(EMPTY_RESULTS);
  const [laneRunning, setLaneRunning] = useState<LaneState<boolean>>(IDLE_LANES);
  const [laneErrors, setLaneErrors] = useState<LaneState<string>>(NO_LANE_ERRORS);
  const [error, setError] = useState("");
  const [specValid, setSpecValid] = useState(true);
  const uploadRef = useRef<HTMLInputElement>(null);
  const running = laneRunning.left || laneRunning.right;
  const criteria = criteriaByTask[task];
  const parsedCriteria = classificationCriteriaSchema.safeParse(criteria);
  const customizedSpec = !sameSpec(criteria, defaultCriteria[task]);

  async function classify() {
    if (running || !specValid) return;
    if (!parsedCriteria.success) {
      setError(parsedCriteria.error.issues[0]?.message ?? "Fix the System One questions before running.");
      return;
    }
    setLaneRunning({ left: true, right: false });
    setLaneErrors(NO_LANE_ERRORS);
    setError("");
    setResults(EMPTY_RESULTS);
    try {
      const image = selection.src.startsWith("data:")
        ? selection.src
        : await imageToDataUrl(selection.src);
      await runLane("left", "pi", image, task, parsedCriteria.data);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Image classification failed.");
      setLaneRunning(IDLE_LANES);
    }
  }

  async function runLane(
    lane: LaneKey,
    model: ImageModel,
    image: string,
    classificationTask: ImageTask,
    classificationCriteria: ClassificationCriterion[],
  ) {
    try {
      const result = await classifyWithModel(
        model,
        image,
        classificationTask,
        classificationCriteria,
      );
      setResults(previous => ({ ...previous, [lane]: result }));
    } catch (caught) {
      setLaneErrors(previous => ({ ...previous, [lane]: errorMessage(caught) }));
    } finally {
      setLaneRunning(previous => ({ ...previous, [lane]: false }));
    }
  }

  function chooseSample(sample: typeof fashionSamples[number]) {
    setSelection({
      kind: "sample",
      task: "fashion",
      src: sample.src,
      name: sample.name,
      expected: sample.label,
      corpusName: "Fashion-MNIST test corpus",
    });
    setResults(EMPTY_RESULTS);
    setLaneErrors(NO_LANE_ERRORS);
    setError("");
  }

  function chooseSlideVariant(
    deck: typeof slideDecks[number],
    slide: typeof deck.slides[number],
    variant: typeof slide.variants[number],
  ) {
    setSelection({
      kind: "sample",
      task: "slide-quality",
      src: variant.src,
      name: `${deck.name} · ${slide.name} · ${variant.name}`,
      corpusName: deck.sourceName,
    });
    clearOutcomes();
  }

  function chooseUseCase(nextUseCase: MultimodalUseCase) {
    setUseCase(nextUseCase);
    setSpecValid(true);
    if (nextUseCase !== "food" && nextUseCase !== "bounding-boxes") setSelection(initialSelection(nextUseCase));
    const url = new URL(window.location.href);
    url.searchParams.set("useCase", nextUseCase);
    window.history.replaceState(window.history.state, "", url);
    clearOutcomes();
  }

  function clearOutcomes() {
    setResults(EMPTY_RESULTS);
    setLaneErrors(NO_LANE_ERRORS);
    setError("");
  }

  function chooseUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setError("Choose a PNG, JPEG, or WebP image.");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setError("Images must be 5 MB or smaller.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") return;
      setSelection({ kind: "upload", task, src: reader.result, name: file.name });
      clearOutcomes();
    };
    reader.onerror = () => setError("The selected image could not be read.");
    reader.readAsDataURL(file);
  }

  const expected = selection.kind === "sample" && !customizedSpec
    ? selection.expected ?? null
    : null;
  const isSlideTask = task === "slide-quality";

  function renderUseCaseSelector(disabled: boolean) {
    return (
      <div className="playground-selector">
        <span>Use case</span>
        <Select label="Use case" value={useCase} onChange={value => chooseUseCase(value as MultimodalUseCase)}
          options={USE_CASE_OPTIONS} disabled={disabled} />
      </div>
    );
  }

  if (useCase === "food") return <FoodProfilerLab corpusSelector={renderUseCaseSelector} />;
  if (useCase === "bounding-boxes") return <BoundingBoxLab corpusSelector={renderUseCaseSelector} />;

  return (
    <Playground className="image-playground" label="Image classifier" title="Multimodal" subtitle="Classification playground"
      status={(
        <>
          <span><span className="status-dot" />{running ? "Evaluating image" : "Multimodal workspace"}</span>
          <span>{criteria.length} {criteria.length === 1 ? "question" : "questions"}<span className="playground-status-divider">/</span>MD1<span className="playground-status-divider">/</span>{selection.kind === "upload" ? "Local upload" : "Bundled corpus"}</span>
        </>
      )}
    >
        <input
          ref={uploadRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={chooseUpload}
          hidden
        />

        {error && <div className="classifier-error" role="alert"><ImagePlus size={14} />{error}</div>}

        <PlaygroundPanels rightLabel="corpus selector" left={(
            <SpecEditor
              key={task}
              value={criteria}
              defaults={defaultCriteria[task]}
              disabled={running}
              onValidityChange={setSpecValid}
              onChange={next => {
                setCriteriaByTask(previous => ({ ...previous, [task]: next }));
                clearOutcomes();
              }}
              note={customizedSpec ? "Corpus match indicators are hidden until the default questions are restored." : undefined}
            />
        )} center={(
        <section className="playground-pane image-comparison-pane" aria-labelledby="image-comparison-title">
          <PlaygroundPaneHeader id="image-comparison-title" title="MD1 evaluation" icon={<Columns3 size={15} />}
            status={<span className={`playground-run-status ${running ? "running" : laneErrors.left || laneErrors.right ? "failed" : results.left || results.right ? "complete" : ""}`}><i aria-hidden="true" />{running ? "Running" : laneErrors.left || laneErrors.right ? "Call failed" : results.left || results.right ? "Complete" : "Ready"}</span>}
            actions={<button className="playground-run" disabled={running || !specValid || !parsedCriteria.success} onClick={classify}>
              {running ? <LoaderCircle className="spin" size={14} /> : <Play size={14} fill="currentColor" />}
              {running ? "Running..." : "Run"}
            </button>}
          />
          <div className="playground-scroll" key={selection.src}>
        <div className="image-classifier-grid">
          <div className="image-stage">
            <div className="image-stage-heading">
              <span>Selected image</span>
              {selection.kind === "sample" && selection.expected && !customizedSpec && (
                <small>Expected · {selection.expected}</small>
              )}
              {(customizedSpec || (selection.kind === "sample" && !selection.expected)) && (
                <small>{customizedSpec ? "Custom questions" : "Unlabeled source variant"}</small>
              )}
            </div>
            <div className={`image-preview ${isSlideTask ? "slide" : ""}`}>
              <Image src={selection.src} alt={selection.name} fill sizes="(max-width: 900px) 90vw, 50vw" loading="eager" unoptimized />
            </div>
            <strong>{selection.name}</strong>
            <span>{selection.kind === "sample" ? selection.corpusName : "Uploaded image"}</span>
          </div>

          <div className="image-comparison-results" aria-live="polite">
            <ResultPanel
              result={results.left}
              running={laneRunning.left}
              error={laneErrors.left}
              expected={expected}
            />
          </div>
        </div>
          </div>
        </section>
        )} right={(
          <CorpusPane key={task} count={isSlideTask ? 18 : 10} disabled={running} onUpload={() => uploadRef.current?.click()}
            selector={renderUseCaseSelector(running)}>
        {task === "fashion" ? (
          <FashionCorpus
            selection={selection}
            onSelect={chooseSample}
            disabled={running}
          />
        ) : (
          <SlideCorpus
            selection={selection}
            onSelect={chooseSlideVariant}
            disabled={running}
          />
        )}
          </CorpusPane>
        )} />
    </Playground>
  );
}

function FashionCorpus({
  selection,
  onSelect,
  disabled,
}: {
  selection: Selection;
  onSelect: (sample: typeof fashionSamples[number]) => void;
  disabled: boolean;
}) {
  return (
    <ImageCorpus title="Fashion-MNIST" sourceUrl="https://github.com/zalandoresearch/fashion-mnist"
      samples={fashionSamples.map(sample => ({ ...sample, id: sample.src, caption: sample.label }))}
      selectedId={selection.kind === "sample" ? selection.src : null} onSelect={onSelect} disabled={disabled}>
      <p className="image-corpus-note">Dataset © 2017 Zalando SE, MIT License.</p>
    </ImageCorpus>
  );
}

function SlideCorpus({
  selection,
  onSelect,
  disabled,
}: {
  selection: Selection;
  onSelect: (
    deck: typeof slideDecks[number],
    slide: typeof slideDecks[number]["slides"][number],
    variant: typeof slideDecks[number]["slides"][number]["variants"][number],
  ) => void;
  disabled: boolean;
}) {
  return (
    <section className="image-corpus slide-corpus" aria-labelledby="image-corpus-title">
      <div className="section-heading">
        <h3 id="image-corpus-title">PowerPoint slides</h3>
      </div>
      {slideDecks.map(deck => (
        <section className="slide-deck" key={deck.id} aria-labelledby={`deck-${deck.id}`}>
          <div className="slide-deck-heading">
            <div>
              <small>Source deck</small>
              <h3 id={`deck-${deck.id}`}>{deck.name}</h3>
            </div>
            <span>6 slides · 3 variants</span>
          </div>
          <div className="slide-groups">
            {deck.slides.map(slide => (
              <section className="slide-group" key={slide.number} aria-label={slide.name}>
                <h4>{slide.name}</h4>
                <div className="slide-variant-grid">
                  {slide.variants.map(variant => (
                    <button
                      key={variant.label}
                      className={selection.kind === "sample" && selection.src === variant.src ? "selected" : ""}
                      onClick={() => onSelect(deck, slide, variant)}
                      disabled={disabled}
                      aria-pressed={selection.kind === "sample" && selection.src === variant.src}
                      aria-label={`Select ${deck.name} ${slide.name} ${variant.name}`}
                    >
                      <span><Image src={variant.src} alt="" fill sizes="240px" /></span>
                      <strong>{variant.name}</strong>
                    </button>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </section>
      ))}
    </section>
  );
}

function ResultPanel({
  result,
  running,
  error,
  expected,
}: {
  result: LaneResult | null;
  running: boolean;
  error: string;
  expected: ImageLabel | null;
}) {
  const classifications = result?.results ?? [];
  const matches = expected && classifications.length === 1
    ? "label" in classifications[0] && classifications[0].label === expected
    : null;
  const tokens = result ? imageUsageTokens(result.usage) : null;
  return (
    <div className="image-result-panel">
      <div className="image-result-heading">
        <span className="image-lane-label">MD1<span>System one</span></span>
        <strong>{primaryModelName}</strong>
      </div>
      {!result && !running && !error && (
        <div className="image-result-empty"><ScanEye size={22} /><strong>Awaiting evaluation</strong><p>Run MD1 to inspect labels, confidence, and usage.</p></div>
      )}
      {running && <div className="image-result-loading"><LoaderCircle className="spin" /> Reading pixels…</div>}
      {error && !running && <div className="image-lane-error" role="alert">{error}</div>}
      {result && classifications.length > 0 && (
        <>
          <div className="image-quality-results">
            {classifications.map(classification => (
              <div className="image-quality-result" key={classification.id}>
                <span>{classification.id}</span>
                <strong>{"label" in classification ? classification.label
                  : classification.type === "noul" ? `${Math.round(classification.value * 100)}% yes`
                    : `${classification.value.toFixed(2)} / ${classification.max}`}</strong>
                {classification.type === "noul" && <small>Yes probability</small>}
                {classification.type === "score" && <small>Ordered-level score · not a probability</small>}
                {classification.type !== "noul" && (
                <div className={`image-confidence ${
                  classification.confidence === undefined ? "unavailable" : ""
                }`}>
                  <span>
                    {classification.confidence === undefined
                      ? "Confidence not reported"
                      : "Choice confidence"}
                  </span>
                  <b>
                    {classification.confidence === undefined
                      ? "--"
                      : `${Math.round(classification.confidence * 100)}%`}
                  </b>
                  <i>
                    <em style={{
                      width: classification.confidence === undefined
                        ? "0%"
                        : `${classification.confidence * 100}%`,
                    }} />
                  </i>
                </div>
                )}
              </div>
            ))}
          </div>
          <div className="image-call-metrics">
            <span>
              <small>Latency</small>
              <b>{formatLatency(result.latencyMs)}</b>
            </span>
            <span>
              <small>Est. cost</small>
              <b>{formatImageCost(result.costUsd)}</b>
            </span>
            <span><small>Input tokens</small><b>{formatTokens(tokens?.input ?? null)}</b></span>
            <span><small>Output tokens</small><b>{formatTokens(tokens?.output ?? null)}</b></span>
          </div>
          {matches !== null && (
            <div className={matches ? "image-match pass" : "image-match miss"}>
              {matches && <Check size={14} />}
              {matches ? "Matches corpus label" : `Expected ${expected}`}
            </div>
          )}
        </>
      )}
    </div>
  );
}

async function classifyWithModel(
  model: ImageModel,
  image: string,
  task: ImageTask,
  criteria: ClassificationCriterion[],
): Promise<LaneResult> {
  const data = await request("image-classifier/classify", {
        method: "POST",
          body: JSON.stringify({ image, task, questions: specQuestions(criteria) }),
      });
  const parsed = imageCallResponseSchema.parse(data);
  return {
    ...parsed,
    latencyMs: piCallLatency(data),
    costUsd: estimateUsageCostUsd(parsed.usage, computerUseEstimateRates[model]),
  };
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Classification failed.";
}

function formatLatency(milliseconds: number | undefined) {
  if (milliseconds === undefined) return "—";
  return milliseconds < 1000
    ? `${Math.round(milliseconds)} ms`
    : `${(milliseconds / 1000).toFixed(2)} s`;
}

function formatImageCost(cost: number | null) {
  if (cost === null) return "n/a";
  if (cost === 0) return "$0";
  if (cost < 0.0001) {
    return `$${cost.toFixed(8).replace(/0+$/, "")}`;
  }
  return `$${cost.toFixed(4)}`;
}

function formatTokens(tokens: number | null) {
  return tokens === null ? "n/a" : tokens.toLocaleString("en-US");
}

async function imageToDataUrl(src: string) {
  const response = await fetch(src);
  if (!response.ok) throw new Error("The sample image could not be loaded.");
  const blob = await response.blob();
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string"
      ? resolve(reader.result)
      : reject(new Error("The sample image could not be encoded."));
    reader.onerror = () => reject(new Error("The sample image could not be encoded."));
    reader.readAsDataURL(blob);
  });
}

function cloneCriteria(criteria: ClassificationCriterion[]) {
  return criteria.map(criterion => ({
    ...criterion,
    options: criterion.options.map(option => ({ ...option })),
  }));
}
