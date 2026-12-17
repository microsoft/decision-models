import { post } from "../frontend/client";
import { cozyKey, type Activity, type EnjoymentAnswer, type Participant } from "./types";

export function apiParticipant(person: Participant, activities: Activity[]) {
  const names = (ids?: string[]) => (ids ?? []).map(id => activities.find(activity => activity.id === id)?.name).filter((name): name is string => !!name);
  return { id: person.id, name: person.name, likes: person.likes, loved: names(person.loved), passed: names(person.passed) };
}

export async function askCozy(activities: Activity[], people: Participant[], all: Activity[]) {
  const data = await post("cozy", {
    activities: activities.map(({ id, name, description }) => ({ id, name, description })),
    participants: people.map(person => apiParticipant(person, all)),
  }) as { answers: Record<string, Record<string, EnjoymentAnswer>> };
  const out: Record<string, EnjoymentAnswer> = {};
  for (const activity of activities) for (const person of people) out[cozyKey(activity, person, all)] = data.answers[activity.id][person.id];
  return out;
}
