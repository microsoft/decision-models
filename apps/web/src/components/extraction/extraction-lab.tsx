"use client";

import Image from "next/image";
import { FileScan, FileText, LoaderCircle, Play, Trash2, Upload } from "lucide-react";
import { useRef, useState, type ChangeEvent } from "react";
import { Playground, PlaygroundPanels, PlaygroundPaneHeader } from "@/components/playground/playground";
import { CorpusPane } from "@/components/image-classifier/image-corpus";
import { request } from "@/lib/backend";
import {
  editorToFields, extractionRequestSchema, fieldsToEditor, MAX_EXTRACTION_IMAGE_BYTES,
  parseExtractionResponse, sourceExcerpt, validateExtractionEditor, type ExtractionAnswer, type ExtractionResponse,
} from "@/lib/extraction";
import { extractionSamples, type ExtractionSample } from "@/lib/extraction-corpus";
import { ExtractionFieldEditor } from "./extraction-field-editor";
import "./extraction-lab.css";

type SourceImage = ExtractionSample["images"][number];

function readDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("The image could not be read."));
    reader.onload = () => typeof reader.result === "string"
      ? resolve(reader.result) : reject(new Error("The image could not be read."));
    reader.readAsDataURL(blob);
  });
}

function imageDimensions(src: string) {
  return new Promise<{ width: number; height: number }>((resolve, reject) => {
    const image = new window.Image();
    image.onerror = () => reject(new Error("The selected image could not be decoded."));
    image.onload = () => {
      if (image.naturalWidth * image.naturalHeight > 25_000_000) {
        reject(new Error("Images must not exceed 25 megapixels. Resize them locally."));
      } else resolve({ width: image.naturalWidth, height: image.naturalHeight });
    };
    image.src = src;
  });
}

export function ExtractionLab() {
  const [sample, setSample] = useState(extractionSamples[0]);
  const [state, setState] = useState(sample.state);
  const [images, setImages] = useState<SourceImage[]>(sample.images);
  const [referenceDate, setReferenceDate] = useState(sample.referenceDate);
  const [defaults, setDefaults] = useState(() => fieldsToEditor(sample.fields));
  const [fields, setFields] = useState(defaults);
  const [editorKey, setEditorKey] = useState(0);
  const [specValid, setSpecValid] = useState(true);
  const [selectedImage, setSelectedImage] = useState(0);
  const [result, setResult] = useState<ExtractionResponse | null>(null);
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [running, setRunning] = useState(false);
  const [reading, setReading] = useState(false);
  const uploadRef = useRef<HTMLInputElement>(null);
  const busy = running || reading;
  const valid = specValid && !validateExtractionEditor(fields) &&
    (state.trim().length > 0 || images.length > 0) && /^\d{4}-\d{2}-\d{2}$/.test(referenceDate);
  const preview = images[selectedImage];
  const evidence = selectedAnswer ? result?.answers[selectedAnswer] : null;

  function clearResults() {
    setResult(null);
    setSelectedAnswer(null);
    setError("");
  }

  function chooseSample(next: ExtractionSample) {
    setSample(next);
    setState(next.state);
    setImages(next.images);
    setReferenceDate(next.referenceDate);
    const fields = fieldsToEditor(next.fields);
    setDefaults(fields);
    setFields(fields);
    setEditorKey(key => key + 1);
    setSpecValid(true);
    setSelectedImage(0);
    clearResults();
  }

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!files.length) return;
    if (images.length + files.length > 4) { setError("Provide at most four images. Remove an image before adding more."); return; }
    if (files.some(file => !["image/png", "image/jpeg", "image/webp"].includes(file.type))) {
      setError("Choose PNG, JPEG, or WebP images."); return;
    }
    if (files.some(file => file.size > MAX_EXTRACTION_IMAGE_BYTES)) {
      setError("Each image must be 8 MiB or smaller."); return;
    }
    setReading(true);
    try {
      const added = await Promise.all(files.map(async file => {
        const src = await readDataUrl(file);
        return { src, name: file.name, ...await imageDimensions(src) };
      }));
      setImages(previous => [...previous, ...added]);
      setSelectedImage(images.length);
      clearResults();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Image upload failed.");
    } finally {
      setReading(false);
    }
  }

  async function extract() {
    if (busy || !valid) return;
    clearResults();
    setRunning(true);
    try {
      const encoded = await Promise.all(images.map(async image => {
        if (image.src.startsWith("data:")) return image.src;
        const response = await fetch(image.src);
        if (!response.ok) throw new Error("A corpus image could not be loaded.");
        return readDataUrl(await response.blob());
      }));
      const payload = extractionRequestSchema.parse({
        state, images: encoded, reference_date: referenceDate, fields: editorToFields(fields),
      });
      const data = await request("extraction/extract", { method: "POST", body: JSON.stringify(payload) });
      setResult(parseExtractionResponse(data, payload.fields));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Extraction failed.");
    } finally {
      setRunning(false);
    }
  }

  function selectAnswer(name: string, answer: ExtractionAnswer) {
    setSelectedAnswer(selectedAnswer === name ? null : name);
    if (answer.source?.startsWith("image:")) {
      const index = Number(answer.source.slice(6)) - 1;
      if (Number.isInteger(index) && index >= 0 && index < images.length) setSelectedImage(index);
    }
  }

  return (
    <Playground className="image-playground extraction-playground" label="Extraction playground"
      title="Extraction" subtitle="Typed-field preview"
      releaseStage="Preview"
      status={<>
        <span><span className="status-dot" />{reading ? "Reading images" : running ? "Extracting fields" : "Extraction workspace"}</span>
        <span>{fields.length} fields / {images.length} of 4 images / {state.length} text characters</span>
      </>}>
      <input ref={uploadRef} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden
        disabled={busy} onChange={upload} aria-label="Upload extraction images" />
      {error && <div className="classifier-error" role="alert">{error}</div>}
      <PlaygroundPanels leftLabel="Extraction Fields" left={(
        <ExtractionFieldEditor key={editorKey} value={fields} defaults={defaults} disabled={busy}
          onValidityChange={valid => { setSpecValid(valid); if (!valid) clearResults(); }}
          onChange={next => { setFields(next); clearResults(); }} />
      )} center={(
        <section className="playground-pane image-comparison-pane" aria-labelledby="extraction-source-title">
          <PlaygroundPaneHeader id="extraction-source-title" title="Source & extracted fields" icon={<FileScan size={15} />}
            actions={<button type="button" className="playground-run" disabled={busy || !valid} onClick={extract}>
              {busy ? <LoaderCircle size={14} className="spin" /> : <Play size={14} />}
              {reading ? "Reading images..." : running ? "Extracting..." : "Extract fields"}
            </button>} />
          <div className="playground-scroll">
            <p className="preview-notice" role="note">Editor preview only: live typed-field extraction requires a private preview API, not the public Foundry System One deployment.</p>
            <div className="extraction-source">
              <div className="extraction-source-heading"><strong>{sample.name}</strong>
                <label>Reference date<input type="date" aria-label="Reference date" value={referenceDate}
                  disabled={busy} onChange={event => { setReferenceDate(event.target.value); clearResults(); }} /></label>
              </div>
              <label className="extraction-state"><span>Text to extract from</span>
                <textarea aria-label="Source text" value={state} maxLength={100_000} disabled={busy}
                  placeholder="Paste text here, or extract from images alone." onChange={event => { setState(event.target.value); clearResults(); }} />
              </label>
              {images.length > 0 && <>
                <div className="extraction-image-tabs" aria-label="Ordered source images">
                  {images.map((image, index) => (
                    <div key={`${image.src}-${index}`}>
                      <button type="button" aria-label={`View image ${index + 1}: ${image.name}`} aria-pressed={selectedImage === index}
                        onClick={() => { setSelectedImage(index); setSelectedAnswer(null); }}>{index + 1}. {image.name}</button>
                      <button type="button" aria-label={`Remove image ${index + 1}`} disabled={busy} onClick={() => {
                        setImages(previous => previous.filter((_, current) => current !== index));
                        setSelectedImage(0); clearResults();
                      }}><Trash2 size={12} /></button>
                    </div>
                  ))}
                </div>
                {preview && <div className="extraction-image-frame">
                  <Image src={preview.src} alt={preview.name} width={preview.width} height={preview.height} unoptimized
                    loading="eager" />
                  <small>Image {selectedImage + 1} of {images.length} · images are sent in this order, before the text.</small>
                </div>}
              </>}
              <button type="button" className="extraction-add-image" disabled={busy || images.length >= 4}
                onClick={() => uploadRef.current?.click()}><Upload size={13} /> Add images ({images.length}/4)</button>
            </div>
            <div className="extraction-results" aria-live="polite">
              {!result && <div className="image-result-empty"><FileScan size={26} />
                <strong>{running ? "Pi is extracting the requested fields" : "Turn evidence into typed fields"}</strong>
                <p>Choose an example or edit the source and fields, then run extraction.</p>
              </div>}
              {result && <>
                <div className="extraction-result-meta"><strong>{result.model}</strong>
                  <span>{result.pi_elapsed_ms === undefined ? "No Pi timing" : `${Math.round(result.pi_elapsed_ms)} ms Pi call`}</span>
                </div>
                {result.truncated && <p role="alert" className="extraction-warning">The endpoint reported truncated evidence. These results may be incomplete; shorten the source and rerun.</p>}
                {fields.map(field => {
                  const answer = result.answers[field.name];
                  const imageGuess = answer.type === "text" && answer.source?.startsWith("image:") && answer.guess != null;
                  return (
                    <article key={field.name} className={`extraction-answer ${selectedAnswer === field.name ? "selected" : ""}`}>
                      <div className="extraction-answer-heading"><strong>{field.name}</strong><span className="extraction-type-badge">{answer.type}</span></div>
                      <strong className="extraction-value">{imageGuess ? String(answer.guess)
                        : answer.value === null ? "Null (not extracted)" : typeof answer.value === "string"
                          ? answer.value : JSON.stringify(answer.value)}</strong>
                      {imageGuess && <small className="extraction-warning">Image transcription · guess only; value is null</small>}
                      <div className="extraction-answer-metrics">
                        <span>Absence probability {answer.p_null.toFixed(4)}</span>
                        <span>Model confidence {answer.confidence.toFixed(4)}</span>
                        {(answer.unit || ("unit" in field && field.unit)) && <span>Unit: {answer.unit ?? field.unit}</span>}
                      </div>
                      {answer.value === null && !imageGuess && answer.guess != null && <p className="extraction-guess">Unaccepted guess: {JSON.stringify(answer.guess)}</p>}
                      {(answer.source || answer.span || answer.spans) && <button type="button" className="extraction-evidence-button"
                        aria-pressed={selectedAnswer === field.name} onClick={() => selectAnswer(field.name, answer)}>
                        <FileText size={12} /> {answer.source ?? "state spans"}{answer.span ? ` · characters ${answer.span[0]}–${answer.span[1]}` : ""}
                      </button>}
                      {(answer.spans || answer.confidences) && <details className="extraction-item-evidence"><summary>Per-item evidence</summary>
                        <pre>{JSON.stringify({ spans: answer.spans, confidences: answer.confidences }, null, 2)}</pre></details>}
                      <details className="extraction-item-evidence"><summary>Raw field answer</summary>
                        <pre>{JSON.stringify(answer, null, 2)}</pre></details>
                    </article>
                  );
                })}
                <div className="extraction-usage">Usage: {JSON.stringify(result.usage)}</div>
              </>}
              {(evidence?.span || !!evidence?.spans?.length) && <section className="extraction-evidence" aria-label="Source excerpt">
                <strong>Selected source evidence</strong>
                {[...(evidence?.span ? [evidence.span] : []), ...(evidence?.spans ?? [])].map((span, index) => (
                  <p key={index}><mark>{sourceExcerpt(state, span)}</mark></p>
                ))}
              </section>}
              <p className="extraction-preview-note">Preview, not verified truth. Computed values and text lists can be wrong or merged even with high confidence. Image-only text is a guess, not an accepted state span. Missing scalar fields return null; missing lists return [].</p>
            </div>
          </div>
        </section>
      )} rightLabel="extraction corpus" right={(
        <CorpusPane count={extractionSamples.length} disabled={busy || images.length >= 4} onUpload={() => uploadRef.current?.click()}>
          <div className="extraction-corpus">
            <h3>Extraction corpus</h3>
            {extractionSamples.map(item => (
              <button type="button" key={item.id} className={`extraction-corpus-card ${sample.id === item.id ? "selected" : ""}`}
                disabled={busy} aria-label={`Select ${item.name}`} aria-pressed={sample.id === item.id} onClick={() => chooseSample(item)}>
                <span className="extraction-corpus-preview">{item.images[0]
                  ? <Image src={item.images[0].src} alt="" width={180} height={110} unoptimized />
                  : <span><FileText size={20} /><small>{item.state}</small></span>}</span>
                <strong>{item.name}</strong><small>{item.category}</small>
                <span>{Object.keys(item.fields).length} fields · {item.images.length} images</span>
              </button>
            ))}
            <details className="extraction-corpus-notes" open><summary>Original example notes</summary><p>{sample.note}</p></details>
            <p>All images and text are original or fictional demo data. Images are bundled locally; no third-party image URLs are sent. Upload PNG/JPEG/WebP, up to 8 MiB each and four images total.</p>
          </div>
        </CorpusPane>
      )} />
    </Playground>
  );
}
