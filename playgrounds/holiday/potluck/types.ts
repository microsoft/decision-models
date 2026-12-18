import catalogJson from "./catalog.json";
import { norm } from "../frontend/client";

export interface Guest { id: string; name: string; text: string }
export interface PotluckScenario { id: string; title: string; people: number; guests: Guest[] }
export const courses = ["main", "side", "veg", "dessert", "drink", "snack"] as const;
export type Course = (typeof courses)[number];
export interface PotluckAnswer { course: Course; probabilities: Record<string, number>; vegetarian: number }

/** Preset scenarios and dish suggestions. */
export const catalog = catalogJson as { scenarios: PotluckScenario[]; suggestions: string[] };

export function potluckKey(text: string) {
  return norm(text);
}
