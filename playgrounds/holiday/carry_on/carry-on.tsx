"use client";

import { useMemo, useState } from "react";
import { Briefcase, ImagePlus, Plane, Shirt, X } from "lucide-react";
import { askCarryOn } from "./client";
import { perItem, useAnswerCache } from "../frontend/client";
import { CARRY_ON_CAPACITY, packCarryOn, slotLabel } from "./policy";
import { carryOnKey, catalog, garmentImage, type Garment, type GarmentAnswer } from "./types";
import { PaneHeading } from "../frontend/holiday-frame";
import { RunBar } from "../frontend/run-bar";

type ClosetItem = Garment & { image?: string };

function Hanger() {
  return (
    <svg className="closet-hanger" viewBox="0 0 48 20" aria-hidden="true">
      <path d="M21 5.5a3 3 0 1 1 3 3v2.5M24 11 4 18h40z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

async function resize(file: File) {
  const bitmap = await createImageBitmap(file);
  const scale = 448 / Math.max(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(280, Math.round(bitmap.width * scale));
  canvas.height = Math.max(280, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  const width = bitmap.width * scale, height = bitmap.height * scale;
  context.drawImage(bitmap, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
  return canvas.toDataURL("image/jpeg", 0.85);
}

export function CarryOn() {
  const trips = catalog.trips;
  const [tripId, setTripId] = useState(trips[0].id);
  const [purpose, setPurpose] = useState(trips[0].purpose);
  const [nights, setNights] = useState(trips[0].nights);
  const [closet, setCloset] = useState<ClosetItem[]>(catalog.garments);
  const [removed, setRemoved] = useState<ClosetItem[]>([]);
  const cache = useAnswerCache<GarmentAnswer>();
  const trip = { purpose, nights };
  const answer = (id: string) => cache.get(carryOnKey(id, trip));
  const missing = closet.filter(garment => !answer(garment.id));
  const ready = closet.length > 0 && missing.length === 0;
  const plan = useMemo(() => ready ? packCarryOn(closet, id => cache.get(carryOnKey(id, { purpose, nights })), nights)
    : { packed: [], worn: [], left: {}, volume: 0, capacity: CARRY_ON_CAPACITY }, [ready, closet, purpose, nights, cache]);
  const byId = (id: string) => closet.find(garment => garment.id === id)!;
  const src = (garment: ClosetItem) => garment.image ?? garmentImage(garment.id);

  const pickTrip = (id: string) => {
    const preset = trips.find(item => item.id === id)!;
    setTripId(id); setPurpose(preset.purpose); setNights(preset.nights);
  };
  const upload = async (file: File | undefined) => {
    if (!file || closet.length >= 18) return;
    const image = await resize(file);
    const name = file.name.replace(/\.[^.]+$/, "").slice(0, 40) || "My item";
    setCloset([...closet, { id: `upload-${Date.now().toString(36)}`, name, image }]);
  };
  const volumePct = Math.min(100, Math.round((plan.volume / plan.capacity) * 100));

  return (
    <div className="holiday-grid carry">
      <section className="holiday-panel carry-closet-panel" aria-labelledby="closet-title">
        <PaneHeading id="closet-title" icon={<Shirt size={14} />} title="The closet" count={closet.length}>
          <span className="holiday-hint">MD1 sees only the photo</span>
        </PaneHeading>
        <div className="holiday-pane-body">
        <div className="carry-trip">
          <div className="carry-trip-row">
            <div className="holiday-tabs" role="group" aria-label="Trip">
              {trips.map(item => <button key={item.id} type="button" aria-pressed={tripId === item.id} onClick={() => pickTrip(item.id)}>{item.emoji} {item.title}</button>)}
            </div>
            <label className="holiday-slider carry-nights"><span>Nights: <b>{nights}</b></span>
              <input type="range" min={1} max={7} value={nights} onChange={event => { setNights(Number(event.target.value)); setTripId(""); }} /></label>
          </div>
          <label className="carry-purpose">
            <span>Where are you going and what are you doing?</span>
            <textarea rows={1} maxLength={300} value={purpose} onChange={event => { setPurpose(event.target.value); setTripId(""); }} />
          </label>
        </div>
        <div className="wardrobe">
        <span className="wardrobe-crown" aria-hidden="true" />
        <div className="closet-rail">
          {closet.map(garment => {
            const result = answer(garment.id);
            const state = plan.packed.includes(garment.id) ? "packed" : plan.worn.includes(garment.id) ? "worn" : plan.left[garment.id] ? "left" : "pending";
            return (
              <figure key={garment.id} className="closet-item" data-state={state}>
                <Hanger />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src(garment)} alt={garment.name} width={448} height={448} />
                {state !== "pending" && <figcaption>
                  {state === "packed" && <em className="closet-badge closet-badge-packed">Packed</em>}
                  {state === "worn" && <em className="closet-badge closet-badge-worn"><Plane size={11} aria-hidden="true" /> On the plane</em>}
                  {state === "left" && <em className="closet-badge">{plan.left[garment.id]}</em>}
                </figcaption>}
                {result && <span className="closet-meter" title={`Usefulness ${result.usefulness.toFixed(1)} / 4 · ${Math.round(result.packable * 100)}% packable · ${slotLabel(result.slot)}`}>
                  <span style={{ width: `${(result.usefulness / 4) * 100}%` }} />
                </span>}
                <button type="button" className="holiday-icon-button closet-remove" aria-label={`Remove ${garment.name}`}
                  onClick={() => { setCloset(closet.filter(item => item.id !== garment.id)); setRemoved([...removed, garment]); }}><X size={13} /></button>
              </figure>
            );
          })}
          <label className="closet-item closet-upload" data-disabled={closet.length >= 18 ? "true" : undefined}>
            <Hanger />
            <ImagePlus size={22} aria-hidden="true" />
            <span>Add a photo</span>
            <input type="file" accept="image/png,image/jpeg,image/webp" disabled={closet.length >= 18}
              onChange={event => { void upload(event.target.files?.[0]); event.target.value = ""; }} />
          </label>
        </div>
        </div>
        {removed.length > 0 && (
          <div className="holiday-suggestions">
            {removed.map(garment => <button key={garment.id} type="button" disabled={closet.length >= 18}
              aria-label={`Put back ${garment.name}`} className="closet-restore"
              onClick={() => { setCloset([...closet, garment]); setRemoved(removed.filter(item => item.id !== garment.id)); }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              + <img src={src(garment)} alt="" />
            </button>)}
          </div>
        )}
        </div>
        <RunBar slug="carry-on" missing={missing.length} total={closet.length} status={cache.status} unit="photo checks"
          onRun={all => { const ask = all ? closet : missing; void cache.run(perItem(ask, () => 1, garment => askCarryOn([garment], trip))); }} />
      </section>

      <section className="holiday-panel carry-bag-panel" aria-labelledby="bag-title">
        <PaneHeading id="bag-title" icon={<Briefcase size={14} />} title="One carry-on" count={`${plan.packed.length} packed`} />
        <div className="holiday-pane-body">
        <div className="suitcase">
          <span className="suitcase-handle" aria-hidden="true" />
          <div className="suitcase-body">
            {plan.packed.length === 0 && <p className="suitcase-empty">{ready ? "Nothing useful enough to pack." : `Ask MD1 to look at ${missing.length === closet.length ? "the closet" : `${missing.length} new photo${missing.length === 1 ? "" : "s"}`}.`}</p>}
            {plan.packed.map(id => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={id} src={src(byId(id))} alt={byId(id).name} />
            ))}
          </div>
          <div className="suitcase-meter" aria-label={`Bag ${volumePct}% full`}><span style={{ width: `${volumePct}%` }} /><small>{volumePct}% full</small></div>
        </div>
        <div className="carry-worn">
          <Plane size={16} aria-hidden="true" />
          {plan.worn.length ? <>
            {plan.worn.map(id => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={id} src={src(byId(id))} alt="" />
            ))}
            <span><b>Wear on the plane</b><small>Too bulky to pack, too useful to leave.</small></span>
          </> : <span>Nothing bulky to wear on the plane.</span>}
        </div>
        <p className="holiday-footnote">MD1 judges each photo: does it pack, how useful is it for this trip, what kind of item is it. Code fills a 20-unit bag with the most useful items, caps duplicates by trip length, and lets you wear one bulky coat, pair of shoes, and hat.</p>
        </div>
      </section>
    </div>
  );
}
