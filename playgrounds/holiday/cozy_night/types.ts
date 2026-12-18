import catalogJson from "./catalog.json";
import { norm } from "../frontend/client";

export interface Activity {
  id: string; name: string; emoji: string; kind: "game" | "puzzle" | "cooking" | "craft";
  minutes: number; minPlayers: number; maxPlayers: number; description: string;
}
export interface Participant { id: string; name: string; emoji: string; likes: string; loved?: string[]; passed?: string[] }
/** One activity × participant enjoyment answer: expected score on 0–4. */
export interface EnjoymentAnswer { score: number; probabilities: Record<string, number> }

/** Preset activities and participants. */
export const catalog = catalogJson as { activities: Activity[]; participants: Participant[]; extraParticipants: Participant[] };

export function participantSignature(person: Participant, activities: Activity[]) {
  const names = (ids: string[] | undefined) => (ids ?? [])
    .map(id => activities.find(activity => activity.id === id)?.name).filter(Boolean).map(name => norm(name!)).sort();
  return [norm(person.name), norm(person.likes), names(person.loved).join(","), names(person.passed).join(",")].join("~");
}

export function cozyKey(activity: Activity, person: Participant, activities: Activity[]) {
  return `${activity.id}|${participantSignature(person, activities)}`;
}
