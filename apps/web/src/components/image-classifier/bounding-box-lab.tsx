"use client";

import Image from "next/image";
import { Box, Eye, EyeOff, LoaderCircle, Play } from "lucide-react";
import { useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { Playground, PlaygroundPanels, PlaygroundPaneHeader } from "@/components/playground/playground";
import { request } from "@/lib/backend";
import { boxFields, boxResponseSchema, boxSamples, boxStyle, validateBoxSpec, type BoxResponse } from "@/lib/bounding-boxes";
import { SpecEditor } from "@/components/system-one/spec-editor";
import { specQuestions, systemOneSpecSchema } from "@/lib/system-one-spec";
import { CorpusPane, ImageCorpus } from "./image-corpus";
import "./bounding-box-lab.css";

const COLORS = ["#087f8c", "#c05621", "#7652c8", "#b03676"];
type Selection = { src: string; name: string; width: number; height: number; id?: string };

export function BoundingBoxLab({ corpusSelector }: { corpusSelector: (disabled: boolean) => ReactNode }) {
  const [selection, setSelection] = useState<Selection>(boxSamples[0]);
  const [defaults, setDefaults] = useState(() => boxFields(boxSamples[0].targets));
  const [fields, setFields] = useState(defaults);
  const [specValid, setSpecValid] = useState(true);
  const [result, setResult] = useState<BoxResponse | null>(null);
  const [hidden, setHidden] = useState<string[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const uploadRef = useRef<HTMLInputElement>(null);
  const busy = running || reading;
  const valid = specValid && systemOneSpecSchema.safeParse(fields).success && !validateBoxSpec(fields);

  function clearResults() {
    setResult(null);
    setHidden([]);
    setActive(null);
    setError("");
  }

  function chooseSample(sample: typeof boxSamples[number]) {
    setSelection(sample);
    const next = boxFields(sample.targets);
    setDefaults(next);
    setFields(next);
    setSpecValid(true);
    clearResults();
  }

  function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setError("Choose a PNG, JPEG, or WebP image.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Images must be 5 MB or smaller.");
      return;
    }
    setReading(true);
    const reader = new FileReader();
    const fail = () => {
      setReading(false);
      setError("The selected image could not be decoded.");
    };
    reader.onerror = fail;
    reader.onload = () => {
      const src = reader.result;
      if (typeof src !== "string") { fail(); return; }
      const image = new window.Image();
      image.onerror = fail;
      image.onload = () => {
        setReading(false);
        if (image.naturalWidth * image.naturalHeight > 25_000_000) {
          setError("Image exceeds 25 megapixels. Resize it locally.");
          return;
        }
        setSelection({ src, name: file.name, width: image.naturalWidth, height: image.naturalHeight });
        const next = boxFields(["the main object"]);
        setDefaults(next);
        setFields(next);
        setSpecValid(true);
        clearResults();
      };
      image.src = src;
    };
    reader.readAsDataURL(file);
  }

  async function locate() {
    if (busy || !valid) return;
    clearResults();
    setRunning(true);
    try {
      let image = selection.src;
      if (!image.startsWith("data:")) {
        const response = await fetch(image);
        if (!response.ok) throw new Error("The corpus image could not be loaded.");
        const blob = await response.blob();
        image = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = () => reject(new Error("The image could not be read."));
          reader.onload = () => typeof reader.result === "string"
            ? resolve(reader.result) : reject(new Error("The image could not be read."));
          reader.readAsDataURL(blob);
        });
      }
      const parsed = boxResponseSchema.safeParse(await request("image-classifier/boxes", {
        method: "POST", body: JSON.stringify({ image, questions: specQuestions(fields) }),
      }));
      if (!parsed.success || parsed.data.results.length !== fields.length ||
        parsed.data.results.some((item, index) =>
          item.id !== fields[index].id || item.target !== fields[index].instructions.trim())) {
        throw new Error("The endpoint returned an invalid bounding-box response.");
      }
      setResult(parsed.data);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Bounding-box detection failed.");
    } finally {
      setRunning(false);
    }
  }

  return (
    <Playground className="image-playground box-playground" label="Bounding-box playground"
      title="Multimodal" subtitle="Bounding-box localization" releaseStage="Preview"
      status={<>
        <span><span className="status-dot" />{reading ? "Reading image" : running ? "Locating targets" : "Bounding-box workspace"}</span>
        <span>{fields.length} {fields.length === 1 ? "question" : "questions"} / Box Pi preview / {selection.id ? "Authored corpus" : "Local upload"}</span>
      </>}>
      <input ref={uploadRef} type="file" accept="image/png,image/jpeg,image/webp" hidden
        disabled={busy} onChange={upload} aria-label="Upload bounding-box image" />
      {error && <div className="classifier-error" role="alert">{error}</div>}
      <PlaygroundPanels left={(
        <SpecEditor key={selection.src} value={fields} defaults={defaults} disabled={busy}
          maxQuestions={4} allowedTypes={["box"]} validate={validateBoxSpec}
          onValidityChange={setSpecValid} onChange={next => { setFields(next); clearResults(); }}
          note="This preview endpoint supports Box questions only. Name the image as `photo`. Image bytes and credentials are attached server-side." />
      )} center={(
        <section className="playground-pane image-comparison-pane">
          <PlaygroundPaneHeader id="box-stage-title" title="Visual grounding" icon={<Box size={15} />}
            actions={<button type="button" className="playground-run" disabled={busy || !valid} onClick={locate}>
              {busy ? <LoaderCircle size={14} className="spin" /> : <Play size={14} />}
              {reading ? "Reading image..." : running ? "Locating..." : "Find bounding boxes"}
            </button>} />
          <div className="playground-scroll">
            <p className="preview-notice" role="note">Editor preview only: live bounding boxes require a private preview API. Classification and Food Profiler use your multimodal-capable Foundry deployment.</p>
            <div className="box-stage">
              <div className="image-stage-heading"><span>{selection.name}</span><small>{selection.id ? "Original demo illustration" : "Uploaded image"}</small></div>
              <div className="box-image-frame">
                <Image src={selection.src} alt={selection.name} width={selection.width} height={selection.height}
                  unoptimized loading="eager" className="box-source-image" />
                {result?.results.map((item, index) => !hidden.includes(item.id) && (
                  <button type="button" key={item.id} aria-label={`Box: ${item.target}`}
                    className={`box-overlay ${active === item.id ? "active" : ""}`}
                    style={{ ...boxStyle(item.box), borderColor: COLORS[index], color: COLORS[index] }}
                    onClick={() => setActive(active === item.id ? null : item.id)}>
                    <span style={{ backgroundColor: COLORS[index] }}>{index + 1}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="box-results" aria-live="polite">
              {!result && <div className="image-result-empty"><Box size={26} />
                <strong>{running ? "Pi is locating the requested regions" : "Ask Pi where, not just what"}</strong>
                <p>Choose an image, describe your targets, then run to draw the returned boxes.</p>
              </div>}
              {result && <>
                <div className="box-result-meta"><strong>{result.model}</strong><span>{result.pi_elapsed_ms === undefined ? "No Pi timing" : `${Math.round(result.pi_elapsed_ms)} ms Pi call`}</span></div>
                {result.results.map((item, index) => (
                  <div key={item.id} className={`box-result ${active === item.id ? "active" : ""}`}
                    style={{ borderLeftColor: COLORS[index] }}>
                    <button type="button" className="box-result-target" onClick={() => setActive(active === item.id ? null : item.id)}>
                      <strong>{index + 1}. {item.target}</strong>
                      <small>T {item.box.top.toFixed(3)} · B {item.box.bottom.toFixed(3)} · L {item.box.left.toFixed(3)} · R {item.box.right.toFixed(3)}</small>
                      <small>Relative score: {item.confidence.toFixed(4)} (uncalibrated)</small>
                    </button>
                    <button type="button" className="box-text-button" aria-label={`${hidden.includes(item.id) ? "Show" : "Hide"} ${item.target}`}
                      aria-pressed={!hidden.includes(item.id)} onClick={() => setHidden(previous =>
                        previous.includes(item.id) ? previous.filter(id => id !== item.id) : [...previous, item.id])}>
                      {hidden.includes(item.id) ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                ))}
              </>}
              <p className="box-note">Edges are fractions of the image from its top-left corner. Boxes scale with the image. Preview scores are not probabilities of correctness; a returned box does not prove a target is present.</p>
            </div>
          </div>
        </section>
      )} rightLabel="bounding-box corpus" right={(
        <CorpusPane count={boxSamples.length} disabled={busy} onUpload={() => uploadRef.current?.click()}
          selector={corpusSelector(busy)}>
          <ImageCorpus title="Bounding-box corpus" samples={boxSamples} selectedId={selection.id ?? null}
            onSelect={chooseSample} disabled={busy} className="box-corpus">
            <p className="box-note">Four original, synthetic scenes: everyday objects, packaging, documents, and interfaces. All names, addresses, and values are fictional. You can also upload your own image (PNG, JPEG, WebP; up to 5 MB).</p>
          </ImageCorpus>
        </CorpusPane>
      )} />
    </Playground>
  );
}
