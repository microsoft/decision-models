"use client";

import Image from "next/image";
import { Download, FlaskConical, LoaderCircle, Play, SlidersHorizontal } from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { Playground, PlaygroundPanels, PlaygroundPaneHeader } from "@/components/playground/playground";
import { SpecEditor, type SpecFieldLock } from "@/components/system-one/spec-editor";
import { CorpusPane, ImageCorpus } from "@playgrounds/image_classifier/frontend/image-corpus";
import { fieldsFromQuestions, sameSpec, specQuestions, type SpecFieldInput } from "@/lib/system-one-spec";
import { request } from "@/lib/backend";
import {
  mealLabel, macroPredictionSchema, macroProfileSchema, macroSampleSchema,
  macroReferenceResponseSchema,
  type MacroPrediction, type MacroProfile,
} from "@playgrounds/image_classifier/frontend/food-profiler/macro-predictor";
import "./macro-predictor.css";

export function FoodProfilerLab({ corpusSelector }: { corpusSelector: (disabled: boolean) => ReactNode }) {
  const [profile, setProfile] = useState<MacroProfile | null>(null);
  const [sampleId, setSampleId] = useState<string | null>("plate-01");
  const [photo, setPhoto] = useState<{ id: string; image: string; name?: string } | null>(null);
  const [threshold, setThreshold] = useState(0.6);
  const [result, setResult] = useState<MacroPrediction | null>(null);
  const [error, setError] = useState("");
  const [running, setRunning] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [revealing, setRevealing] = useState(false);
  const [revealed, setRevealed] = useState<ReturnType<typeof macroReferenceResponseSchema.parse> | null>(null);
  const [reload, setReload] = useState(0);
  const [editedQuestions, setEditedQuestions] = useState<SpecFieldInput[] | null>(null);
  const [specValid, setSpecValid] = useState(true);
  const upload = useRef<HTMLInputElement>(null);
  const busy = running || uploading || revealing;
  const sample = profile?.samples.find(item => item.id === sampleId);
  const image = photo?.id === (sampleId ?? "upload") ? photo.image : null;
  const title = sample?.name ?? photo?.name ?? "Food or drink photo";
  const defaults = profile ? fieldsFromQuestions(Object.fromEntries(profile.dimensions.map(dimension => [
    dimension.id, { type: dimension.type, instructions: dimension.instructions, criteria: dimension.criteria },
  ]))) : [];
  const questions = editedQuestions ?? defaults;
  const customizedSpec = !sameSpec(questions, defaults);
  const locks: Record<string, SpecFieldLock> = Object.fromEntries(defaults.map(field => [
    field.id, { type: field.type ?? "choice", options: true },
  ]));

  useEffect(() => {
    const controller = new AbortController();
    request("macro-predictor/profile", { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setProfile(macroProfileSchema.parse(data)); })
      .catch(cause => { if (!controller.signal.aborted) setError(message(cause, "Could not load examples.")); });
    return () => controller.abort();
  }, [reload]);

  useEffect(() => {
    if (sampleId === null) return;
    const controller = new AbortController();
    request("macro-predictor/sample", {
      method: "POST", body: JSON.stringify({ sample_id: sampleId }), signal: controller.signal,
    }).then(data => { if (!controller.signal.aborted) setPhoto(macroSampleSchema.parse(data)); })
      .catch(cause => { if (!controller.signal.aborted) setError(message(cause, "Could not load photo.")); });
    return () => controller.abort();
  }, [sampleId, reload]);

  function clearResult() { setResult(null); setError(""); setRevealed(null); }

  async function chooseUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
        file.size === 0 || file.size > 5 * 1024 * 1024) {
      setError("Choose a PNG, JPEG, or WebP image between 1 byte and 5 MB.");
      return;
    }
    setUploading(true);
    setError("");
    try {
      const image = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === "string"
          ? resolve(reader.result) : reject(new Error("The image could not be read."));
        reader.onerror = () => reject(new Error("The image could not be read."));
        reader.onabort = () => reject(new Error("Reading the image was cancelled."));
        reader.readAsDataURL(file);
      });
      clearResult();
      setSampleId(null);
      setPhoto({ id: "upload", image, name: file.name });
    } catch (cause) {
      setError(message(cause, "The image could not be read."));
    } finally { setUploading(false); }
  }

  async function predict() {
    if (!image || busy || !profile || !specValid) return;
    setRunning(true);
    setResult(null);
    setError("");
    try {
      const data = await request("macro-predictor/classify", {
        method: "POST",
        body: JSON.stringify({
          ...(sampleId ? { sample_id: sampleId } : { image }),
          policy: { classification_threshold: threshold },
          ...(customizedSpec ? { questions: specQuestions(questions) } : {}),
        }),
      });
      setResult(macroPredictionSchema.parse(data));
    } catch (cause) {
      setError(message(cause, "Meal profiling failed. No fallback model was used."));
    } finally { setRunning(false); }
  }

  async function revealReference() {
    if (!sampleId || busy) return;
    setRevealing(true);
    setError("");
    try {
      const data = await request("macro-predictor/reference", {
        method: "POST", body: JSON.stringify({ sample_id: sampleId }),
      });
      setRevealed(macroReferenceResponseSchema.parse(data));
    } catch (cause) {
      setError(message(cause, "Could not load source records."));
    } finally { setRevealing(false); }
  }

  function download() {
    if (!result || !profile) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify({
      source: profile.source, sample, prediction: result,
    }, null, 2)], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `meal-profile-${sampleId ?? "upload"}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Playground className="image-playground" title="Multimodal" subtitle="Qualitative food and drink profiles"
      label="Visual meal profiling"
      status={<><span>{profile ? `Multimodal Pi / ${profile.model}` : "Loading examples..."}</span>
        <span>{result ? `${result.calls.length} call · ${result.pi_elapsed_ms === undefined ? "No Pi timing" : `${(result.pi_elapsed_ms / 1000).toFixed(2)} s Pi calls`} · ${result.status}`
          : "No automatic model calls"}</span></>}>
      <PlaygroundPanels rightLabel="corpus selector" left={profile ? (
        <SpecEditor value={questions} defaults={defaults} disabled={busy} locks={locks}
          onValidityChange={setSpecValid}
          onChange={next => { setEditedQuestions(next); clearResult(); }}
          note={customizedSpec
            ? "Custom wording is not covered by the default calibration results. IDs and labels stay fixed for the meal policy."
            : "Calibrated default questions. Edit instructions and evidence; IDs and labels are bound to the meal policy."} />
      ) : (
        <section className="playground-pane" aria-labelledby="macro-spec-loading">
          <PlaygroundPaneHeader id="macro-spec-loading" title="Typed Questions" icon={<SlidersHorizontal size={15} />} />
          <div className="playground-scroll macro-body">Loading question spec...</div>
        </section>
      )} center={(
        <section className="playground-pane macro-main" aria-labelledby="macro-prediction">
          <PlaygroundPaneHeader id="macro-prediction" title="Visual meal profile" icon={<FlaskConical size={15} />}
            status={<span className={`playground-run-status ${running ? "running" : error ? "failed" : result ? "complete" : ""}`}>
              <i aria-hidden="true" />{running ? "Running" : error ? "Call failed" : result ? "Complete" : "Ready"}
            </span>}
            actions={<button type="button" className="playground-primary" disabled={busy || !image || !profile?.configured || !specValid}
              onClick={() => void predict()}>
              {running ? <LoaderCircle size={14} className="macro-spin" /> : <Play size={13} />}
              {running ? "Profiling..." : "Profile with Pi"}
            </button>} />
          <div className="playground-scroll macro-body">
            {error && <div role="alert" className="macro-error">{error}
              <button type="button" className="playground-secondary" disabled={busy}
                onClick={() => { setError(""); setReload(value => value + 1); }}>Reload examples</button>
            </div>}
            {profile && !profile.configured && <p className="macro-warning">Foundry is not configured. Set FOUNDRY_ENDPOINT and FOUNDRY_DEPLOYMENT in .env.local, run az login, and restart make dev.</p>}
            <div className="macro-flow"><span>One image request</span><span>Eight typed judgments</span><span>{customizedSpec ? "Custom wording" : "No ingredient counting"}</span></div>
            <figure className="macro-photo">
              {image ? <Image src={image} alt={title} width={640} height={480} unoptimized />
                : <div className="macro-empty">Loading photo...</div>}
              <figcaption>{title}<span>{sample ? "Development example" : "Unscored upload"}</span></figcaption>
            </figure>
            {!result && <div className="macro-empty"><FlaskConical size={25} />
              <h3>{running ? "Assessing the visible meal profile" : "What kind of meal is this?"}</h3>
              <p>Low/medium/high macro profiles, apparent serving size and visible dietary compatibility.
                No exact calories, grams or complete ingredient list.</p>
            </div>}
            {result && <>
              <div className="macro-result-heading">
                <h3>{result.status === "not_food" ? "No recognizable food or drink"
                  : result.status === "abstained" ? "Unable to profile this image" : "Meal profile"}</h3>
                <button type="button" className="playground-secondary" onClick={download}><Download size={12} />Report</button>
              </div>
              <div className="macro-profile-cards">
                {profile?.dimensions.map(dimension => {
                  const assessment = result.assessments[dimension.id];
                  return <article key={dimension.id} className="macro-metric" aria-label={dimension.title}>
                    <small>{dimension.title}</small><strong>{mealLabel(assessment.label)}</strong>
                    <span>Selected-label probability: {(assessment.selected_probability * 100).toFixed(0)}%</span>
                    {assessment.reason && <span>{assessment.reason.replaceAll("_", " ")}</span>}
                  </article>;
                })}
              </div>
              <ul className="macro-warning">{result.warnings.map(warning => <li key={warning}>{warning}</li>)}</ul>
              <details className="macro-trace"><summary>Inspect typed call &amp; evidence</summary>
                <p>{result.version} / {result.model} / input tokens: {result.input_tokens ?? "unknown"} / output tokens: {result.output_tokens ?? "unknown"}</p>
                <pre>{JSON.stringify(result.calls, null, 2)}</pre>
              </details>
            </>}
            <p className="macro-note">Macro levels describe apparent food-class prominence, not grams or percentage of calories.
              Portion size has no known physical scale. Dietary appearance is not certification or medical advice.</p>
            <details className="macro-catalog">
              <summary>Classification policy</summary>
              <p>Each field can be unclear independently. Probability is not a validated accuracy guarantee.</p>
              <label className="macro-control">Selected-label probability gate <strong>{threshold.toFixed(2)}</strong>
                <input type="range" min="0.5" max="0.95" step="0.05" aria-label="Classification probability gate"
                  value={threshold} disabled={busy}
                  onChange={event => { setThreshold(Number(event.target.value)); clearResult(); }} />
              </label>
              <p className="macro-note">All six original examples are exposed development data, not untouched validation.</p>
            </details>
          </div>
        </section>
      )} right={(
        <CorpusPane count={profile?.samples.length ?? 0} disabled={busy} onUpload={() => upload.current?.click()}
          selector={corpusSelector(busy)}>
          <ImageCorpus className="food-corpus" title={profile?.source.name ?? "Food photos"} sourceUrl={profile?.source.url}
            samples={profile?.samples.map(item => ({ ...item, src: item.thumbnail, caption: "Development example" })) ?? []}
            selectedId={sampleId} disabled={busy}
            onSelect={item => { clearResult(); setSampleId(item.id); }}>
            <input ref={upload} type="file" accept="image/png,image/jpeg,image/webp"
              aria-label="Upload food or drink photo" onChange={chooseUpload} disabled={busy} hidden />
            <p className="image-corpus-note">Exposed development examples, not untouched validation. PNG, JPEG, WebP uploads up to 5 MB have no known target labels.</p>
            {profile && <details className="image-corpus-details">
              <summary>Source &amp; attribution</summary>
              <a href={profile.source.url} target="_blank" rel="noreferrer">{profile.source.name}</a>
              <p>{profile.source.attribution}</p>
              <a href={profile.source.license_url} target="_blank" rel="noreferrer">{profile.source.license}</a>
              {sample && <p><a href={sample.image_url} target="_blank" rel="noreferrer">Original source image</a></p>}
            </details>}
            <details className="image-corpus-details">
              <summary>Offline source records</summary>
            <p>Original weighed ingredients and database nutrition are separate source records,
              never model inputs or automatic visual-category truth.</p>
            {sampleId && <button type="button" className="playground-secondary" disabled={busy}
              onClick={() => void revealReference()}>{revealing ? "Loading..." : "Reveal source records"}</button>}
            {revealed?.id === sampleId && <pre className="macro-source-record">{JSON.stringify(revealed.reference, null, 2)}</pre>}
            </details>
          </ImageCorpus>
        </CorpusPane>
      )} />
    </Playground>
  );
}

function message(cause: unknown, fallback: string) {
  return cause instanceof Error ? cause.message : fallback;
}
