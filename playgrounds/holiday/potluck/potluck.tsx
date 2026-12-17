"use client";

import { useMemo, useState } from "react";
import { ChartColumn, Plus, Users, X } from "lucide-react";
import { askPotluck } from "./client";
import { perItem, useAnswerCache } from "../frontend/client";
import { COURSE_LABELS, potluckSpread } from "./policy";
import { catalog, courses, potluckKey, type Course, type Guest, type PotluckAnswer } from "./types";
import { PaneHeading } from "../frontend/holiday-frame";
import { RunBar } from "../frontend/run-bar";

export const COURSE_EMOJI: Record<Course, string> = { main: "🍗", side: "🥔", veg: "🥗", dessert: "🍰", drink: "🥂", snack: "🥨" };
const NAMES = ["Omar", "Lena", "Chris", "Noor", "Ivy", "Ravi", "June", "Theo", "Ana", "Felix"];

export function Potluck() {
  const scenarios = catalog.scenarios;
  const [scenarioId, setScenarioId] = useState(scenarios[0].id);
  const [guests, setGuests] = useState<Guest[]>(scenarios[0].guests);
  const [people, setPeople] = useState(scenarios[0].people);
  const [draft, setDraft] = useState("");
  const cache = useAnswerCache<PotluckAnswer>();
  const answer = (guest: Guest) => cache.get(potluckKey(guest.text));
  const spread = useMemo(() => potluckSpread(guests, guest => cache.get(potluckKey(guest.text)), people), [guests, people, cache]);
  const missing = guests.filter(guest => !answer(guest));

  const pick = (id: string) => {
    const scenario = scenarios.find(item => item.id === id)!;
    setScenarioId(id); setGuests(scenario.guests); setPeople(scenario.people);
  };
  const add = (text: string) => {
    const value = text.trim();
    if (!value || guests.length >= 16) return;
    const used = new Set(guests.map(guest => guest.name));
    const name = NAMES.find(candidate => !used.has(candidate)) ?? `Guest ${guests.length + 1}`;
    setGuests([...guests, { id: `g-${Date.now().toString(36)}`, name, text: value }]);
    setDraft(""); setScenarioId("");
  };
  const headline = spread.callouts[0];

  return (
    <div className="holiday-grid holiday-potluck">
      <section className="holiday-panel" aria-labelledby="potluck-guests">
        <PaneHeading id="potluck-guests" icon={<Users size={14} />} title="Who's bringing what" count={guests.length} />
        <div className="holiday-pane-body">
        <div className="holiday-tabs" role="group" aria-label="Scenario">
          {scenarios.map(scenario => (
            <button key={scenario.id} type="button" aria-pressed={scenarioId === scenario.id} onClick={() => pick(scenario.id)}>{scenario.title}</button>
          ))}
        </div>
        <ul className="potluck-guests">
          {guests.map(guest => {
            const result = answer(guest);
            return (
              <li key={guest.id} data-course={result?.course ?? "pending"}>
                <span className="potluck-emoji" aria-hidden="true">{result ? COURSE_EMOJI[result.course] : "❔"}</span>
                <span className="potluck-guest">
                  <small>{guest.name}</small>
                  <span>{guest.text}</span>
                </span>
                {result
                  ? <span className="potluck-badge" title={`MD1 confidence ${Math.round(result.probabilities[result.course] * 100)}%`}>
                      {COURSE_LABELS[result.course].replace(/s$/, "")}{result.vegetarian >= 0.5 && <span title="Likely vegetarian"> 🌱</span>}
                    </span>
                  : <span className="potluck-badge potluck-badge-pending">Ask MD1</span>}
                <button type="button" className="holiday-icon-button" aria-label={`Remove ${guest.text}`}
                  onClick={() => { setGuests(guests.filter(item => item.id !== guest.id)); setScenarioId(""); }}><X size={14} /></button>
              </li>
            );
          })}
        </ul>
        <form className="holiday-add" onSubmit={event => { event.preventDefault(); add(draft); }}>
          <input value={draft} onChange={event => setDraft(event.target.value)} placeholder="Someone's bringing…" aria-label="Dish to add" maxLength={80} />
          <button type="submit" className="playground-secondary" disabled={!draft.trim() || guests.length >= 16}><Plus size={15} aria-hidden="true" /> Add</button>
        </form>
        <div className="holiday-suggestions" aria-label="Suggestions">
          {catalog.suggestions.filter(text => !guests.some(guest => potluckKey(guest.text) === potluckKey(text))).slice(0, 6).map(text => (
            <button key={text} type="button" onClick={() => add(text)} disabled={guests.length >= 16}>+ {text}</button>
          ))}
        </div>
        </div>
        <RunBar slug="potluck" missing={missing.length} total={guests.length} status={cache.status} unit="labels"
          onRun={all => { const ask = all ? guests : missing; void cache.run(perItem(ask, () => 1, guest => askPotluck([guest]))); }} />
      </section>

      <section className="holiday-panel potluck-table" aria-labelledby="potluck-spread">
        <PaneHeading id="potluck-spread" icon={<ChartColumn size={14} />} title="The spread">
          <label className="holiday-slider holiday-slider-inline">
            <span>Feeding <b>{people}</b> people</span>
            <input type="range" min={4} max={30} value={people} onChange={event => setPeople(Number(event.target.value))} />
          </label>
        </PaneHeading>
        <div className="holiday-pane-body">
        <div className={`potluck-headline potluck-headline-${missing.length ? "pending" : headline?.tone ?? "ok"}`} aria-live="polite">
          <strong>{missing.length ? `Ask MD1 to sort ${missing.length === guests.length ? "the" : missing.length + " new"} dish${missing.length === 1 ? "" : "es"}` : headline ? headline.text : "Balanced table"}</strong>
          <span className="potluck-balance" aria-label={`Balance ${spread.balance} out of 100`}>
            <span style={{ width: `${spread.balance}%` }} /><small>Balance {spread.balance}</small>
          </span>
        </div>
        <div className="potluck-plates">
          {courses.map(course => (
            <div key={course} className="potluck-plate" data-status={spread.status[course]}>
              <div className="potluck-stack" aria-label={`${spread.counts[course]} ${COURSE_LABELS[course]}, ${spread.targets[course]} needed`}>
                {Array.from({ length: Math.max(spread.counts[course], spread.targets[course]) }, (_, index) => (
                  <span key={index} className={index < spread.counts[course] ? "potluck-token" : "potluck-token potluck-token-empty"}>
                    {index < spread.counts[course] ? COURSE_EMOJI[course] : ""}
                  </span>
                ))}
              </div>
              <span className="potluck-plate-label">{COURSE_LABELS[course]}</span>
              <span className="potluck-plate-count"><b>{spread.counts[course]}</b> / {spread.targets[course]}</span>
            </div>
          ))}
        </div>
        {!missing.length && spread.callouts.length > 1 && (
          <ul className="potluck-callouts">
            {spread.callouts.slice(1).map(callout => <li key={callout.text} data-tone={callout.tone}>{callout.text}</li>)}
          </ul>
        )}
        <p className="holiday-footnote">🌱 {spread.vegetarianMains} vegetarian main{spread.vegetarianMains === 1 ? "" : "s"}. Targets scale with the headcount; code does the counting.</p>
        </div>
      </section>
    </div>
  );
}
