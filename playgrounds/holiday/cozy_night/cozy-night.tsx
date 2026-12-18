"use client";

import { useMemo, useState } from "react";
import { Clock, Crown, Dice5, Heart, Plus, Users, X } from "lucide-react";
import { askCozy } from "./client";
import { perItem, useAnswerCache } from "../frontend/client";
import { personalPicks, rankCozy } from "./policy";
import { catalog, cozyKey, type Activity, type EnjoymentAnswer, type Participant } from "./types";
import { PaneHeading } from "../frontend/holiday-frame";
import { RunBar } from "../frontend/run-bar";

const AVATARS = ["🐰", "🦝", "🐨", "🦔", "🐼", "🐯"];
const activities = catalog.activities;

function scoreTone(score: number | undefined) {
  if (score === undefined) return "pending";
  return score >= 3 ? "love" : score >= 2 ? "fine" : "meh";
}

export function CozyNight() {
  const [people, setPeople] = useState<Participant[]>(catalog.participants);
  const [minutes, setMinutes] = useState(90);
  const [aligning, setAligning] = useState<string | null>(null);
  const [draft, setDraft] = useState({ name: "", likes: "" });
  const cache = useAnswerCache<EnjoymentAnswer>();
  const md1 = (activity: Activity, person: Participant) => cache.get(cozyKey(activity, person, activities))?.score;
  const baseline = (activity: Activity, person: Participant) => cache.get(cozyKey(activity, { ...person, loved: [], passed: [] }, activities))?.score;

  const rows = useMemo(() => rankCozy(activities, people, (a, p) => cache.get(cozyKey(a, p, activities))?.score, { minutes }),
    [people, minutes, cache]);
  const favourites = personalPicks(rows, people);
  const pairs = activities.flatMap(activity => people.map(person => ({ activity, person })));
  const missing = pairs.filter(({ activity, person }) => md1(activity, person) === undefined);
  const run = (all: boolean) => {
    const needPeople = all ? people : people.filter(person => missing.some(pair => pair.person.id === person.id));
    const needActivities = all ? activities : activities.filter(activity => missing.some(pair => pair.activity.id === activity.id));
    void cache.run(perItem(needActivities, () => needPeople.length, activity => askCozy([activity], needPeople, activities)));
  };
  const update = (id: string, change: Partial<Participant>) => setPeople(people.map(person => person.id === id ? { ...person, ...change } : person));
  const toggle = (person: Participant, activityId: string, list: "loved" | "passed") => {
    const other = list === "loved" ? "passed" : "loved";
    const current = person[list] ?? [];
    update(person.id, {
      [list]: current.includes(activityId) ? current.filter(id => id !== activityId) : [...current, activityId].slice(-6),
      [other]: (person[other] ?? []).filter(id => id !== activityId),
    });
  };
  const add = (person: Participant) => {
    if (people.length >= 6) return;
    const id = people.some(existing => existing.id === person.id) ? `${person.id}-${people.length}` : person.id;
    setPeople([...people, { ...person, id }]);
  };
  const picker = people.find(person => person.id === aligning);
  const best = rows.find(row => row.rank === 1);

  return (
    <div className="holiday-grid cozy">
      <section className="holiday-panel" aria-labelledby="cozy-people">
        <PaneHeading id="cozy-people" icon={<Users size={14} />} title="Who's in" count={people.length} />
        <div className="holiday-pane-body">
        <ul className="cozy-people">
          {people.map(person => (
            <li key={person.id} className="cozy-person" data-aligning={aligning === person.id ? "true" : undefined}>
              <span className="cozy-avatar" aria-hidden="true">{person.emoji}</span>
              <span className="cozy-person-body">
                <span className="cozy-person-name"><b>{person.name}</b>
                  {favourites[person.id] && <span className="cozy-favourite" title={`${person.name}'s own top pick`}>Top pick: {favourites[person.id]!.emoji} {favourites[person.id]!.name}</span>}
                </span>
                <textarea value={person.likes} rows={2} maxLength={300} aria-label={`What ${person.name} likes`}
                  onChange={event => update(person.id, { likes: event.target.value })} />
                <span className="cozy-picks">
                  {(person.loved ?? []).map(id => <span key={id} className="cozy-pick cozy-pick-love">♥ {activities.find(a => a.id === id)?.name}</span>)}
                  {(person.passed ?? []).map(id => <span key={id} className="cozy-pick cozy-pick-pass">✕ {activities.find(a => a.id === id)?.name}</span>)}
                  <button type="button" className="holiday-link-button" onClick={() => setAligning(aligning === person.id ? null : person.id)}>
                    {aligning === person.id ? "Done picking" : "Pick favourites"}
                  </button>
                </span>
              </span>
              <button type="button" className="holiday-icon-button" aria-label={`Remove ${person.name}`}
                onClick={() => { setPeople(people.filter(p => p.id !== person.id)); if (aligning === person.id) setAligning(null); }}><X size={13} /></button>
            </li>
          ))}
        </ul>
        <form className="cozy-add" onSubmit={event => {
          event.preventDefault();
          if (!draft.name.trim() || !draft.likes.trim()) return;
          add({ id: draft.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "guest", name: draft.name.trim(), likes: draft.likes.trim(), emoji: AVATARS[people.length % AVATARS.length] });
          setDraft({ name: "", likes: "" });
        }}>
          <input value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} placeholder="Name" aria-label="Participant name" maxLength={40} />
          <input value={draft.likes} onChange={event => setDraft({ ...draft, likes: event.target.value })} placeholder="What do they like?" aria-label="What they like" maxLength={300} />
          <button type="submit" className="playground-secondary" disabled={!draft.name.trim() || !draft.likes.trim() || people.length >= 6}><Plus size={15} aria-hidden="true" /> Add</button>
        </form>
        <div className="holiday-suggestions">
          {catalog.extraParticipants.filter(extra => !people.some(person => person.name === extra.name)).map(extra => (
            <button key={extra.id} type="button" onClick={() => add(extra)} disabled={people.length >= 6}>{extra.emoji} {extra.name}</button>
          ))}
        </div>
        <div className="holiday-controls holiday-controls-stack">
          <label className="holiday-slider"><span><Clock size={13} aria-hidden="true" /> We have <b>{minutes >= 180 ? "all night" : `${minutes} min`}</b></span>
            <input type="range" min={15} max={180} step={15} value={minutes} onChange={event => setMinutes(Number(event.target.value))} /></label>
        </div>
        </div>
        <RunBar slug="cozy-night" missing={missing.length} total={pairs.length} status={cache.status} unit="scores" onRun={run} />
      </section>

      <section className="holiday-panel" aria-labelledby="cozy-activities">
        <PaneHeading id="cozy-activities" icon={<Dice5 size={14} />} title="Tonight" count={activities.length}>
          <span className="holiday-hint">{best ? <>Top pick: <b>{best.activity.emoji} {best.activity.name}</b></> : missing.length ? `Ask MD1 for ${missing.length} scores` : "Nothing fits yet"}</span>
        </PaneHeading>
        <div className="holiday-pane-body">
        {picker && <p className="cozy-banner">Picking for <b>{picker.emoji} {picker.name}</b>: tap ♥ or ✕. MD1 uses their picks to re-score everything else.</p>}
        <div className="cozy-tiles">
          {rows.map(row => {
            const { activity } = row;
            return (
              <article key={activity.id} className="cozy-tile" data-rank={row.rank && row.rank <= 3 ? row.rank : undefined} data-unfit={row.reason ? "true" : undefined}>
                {row.rank === 1 && <span className="cozy-crown"><Crown size={12} aria-hidden="true" /> Tonight&apos;s pick</span>}
                <span className="cozy-tile-emoji" aria-hidden="true">{activity.emoji}</span>
                <b>{activity.name}</b>
                <small>{activity.kind} · {activity.minutes} min · {activity.minPlayers}–{activity.maxPlayers} players</small>
                {!row.reason && row.holdout && row.rank !== 1 && (
                  <span className="cozy-note">{people.find(person => person.id === row.holdout)?.name} would rather not</span>
                )}
                {row.reason ? <span className="cozy-reason">{row.reason}</span> : (
                  <span className="cozy-faces">
                    {people.map(person => {
                      const score = row.scores[person.id];
                      const base = baseline(activity, person);
                      const delta = score !== undefined && base !== undefined && (person.loved?.length || person.passed?.length) ? score - base : 0;
                      return (
                        <span key={person.id} className="cozy-face" data-tone={scoreTone(score)}
                          title={`${person.name}: ${score === undefined ? "not scored yet" : `${score.toFixed(1)} / 4`}`}>
                          <span aria-hidden="true">{person.emoji}</span>
                          <span className="cozy-face-score">{score === undefined ? "–" : score.toFixed(1)}</span>
                          {Math.abs(delta) >= 0.5 && <i data-up={delta > 0 ? "true" : undefined}>{delta > 0 ? "▲" : "▼"}</i>}
                        </span>
                      );
                    })}
                  </span>
                )}
                {picker && (
                  <span className="cozy-pick-buttons">
                    <button type="button" aria-pressed={picker.loved?.includes(activity.id) ?? false} aria-label={`${picker.name} loves ${activity.name}`}
                      onClick={() => toggle(picker, activity.id, "loved")}><Heart size={13} /></button>
                    <button type="button" aria-pressed={picker.passed?.includes(activity.id) ?? false} aria-label={`${picker.name} passes on ${activity.name}`}
                      onClick={() => toggle(picker, activity.id, "passed")}><X size={13} /></button>
                  </span>
                )}
              </article>
            );
          })}
        </div>
        </div>
      </section>
    </div>
  );
}
