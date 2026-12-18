/** Application code for Cozy Night Picker: ranks activities so nobody is miserable. */
import type { Activity, Participant } from "./types";

export interface CozyConditions { minutes: number }
export interface CozyRanking {
  activity: Activity;
  /** Hard limit that rules the activity out (time or player count). */
  reason?: string;
  /** The least-happy person, when someone would rather not do it. */
  holdout?: string;
  scores: Record<string, number | undefined>;
  group?: number;
  rank?: number;
}

/** Below this, a person "would rather not" (scores run 0–4). */
export const HOLDOUT = 1.5;

export function personScore(person: Participant, activity: Activity, md1: number | undefined) {
  if (person.passed?.includes(activity.id)) return 0;
  if (person.loved?.includes(activity.id)) return 4;
  return md1;
}

/** Nobody should be miserable: weight the least-happy person above the average. */
export function groupScore(scores: number[]) {
  const min = Math.min(...scores);
  const mean = scores.reduce((sum, value) => sum + value, 0) / scores.length;
  return 0.6 * min + 0.4 * mean;
}

export function rankCozy(
  activities: Activity[], people: Participant[], answer: (activity: Activity, person: Participant) => number | undefined, conditions: CozyConditions,
): CozyRanking[] {
  const rows = activities.map((activity): CozyRanking => {
    const scores = Object.fromEntries(people.map(person => [person.id, personScore(person, activity, answer(activity, person))]));
    let reason: string | undefined;
    if (activity.minutes > conditions.minutes) reason = `Needs ${activity.minutes} min`;
    else if (people.length < activity.minPlayers) reason = `Needs ${activity.minPlayers}+ players`;
    else if (people.length > activity.maxPlayers) reason = `Max ${activity.maxPlayers} players`;
    const values = Object.values(scores);
    const known = people.length > 0 && values.every(value => value !== undefined);
    const group = known ? groupScore(values as number[]) : undefined;
    const least = known ? people.reduce((low, person) => (scores[person.id]! < scores[low.id]! ? person : low)) : undefined;
    const holdout = least && scores[least.id]! < HOLDOUT ? least.id : undefined;
    return { activity, reason, holdout, scores, group };
  });
  rows.filter(row => !row.reason && row.group !== undefined)
    .sort((a, b) => b.group! - a.group!)
    .forEach((row, index) => { row.rank = index + 1; });
  return rows;
}

/** Each person's own favourite among activities that fit the time and group size. */
export function personalPicks(rows: CozyRanking[], people: Participant[]) {
  return Object.fromEntries(people.map(person => {
    const best = rows.filter(row => !row.reason && row.scores[person.id] !== undefined)
      .sort((a, b) => b.scores[person.id]! - a.scores[person.id]! || (b.group ?? 0) - (a.group ?? 0))[0];
    return [person.id, best?.activity];
  })) as Record<string, Activity | undefined>;
}
