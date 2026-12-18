/** Application code for Leftover Remix: turns MD1's item × dish answers into the best set of dishes. */
import { USABLE } from "../frontend/client";
import type { Dish, FridgeItem } from "./types";

export interface LeftoverLimits { maxMinutes: number; maxEffort: number; maxDishes: number }
export interface LeftoverPlan {
  dishes: string[];
  /** Fridge item → dish that uses it. */
  assignment: Record<string, string>;
  minutes: number;
  score: number;
  /** Why each dish was left out. */
  skipped: Record<string, string>;
}

export function urgency(useBy: number) {
  return useBy <= 1 ? 3 : useBy <= 3 ? 2 : 1;
}

/** Bipartite matching: every dish slot gets a distinct usable fridge item. */
function matchSlots(slots: string[], items: FridgeItem[], usable: (item: string, dish: string) => boolean) {
  const owner = new Map<string, number>();
  const tryAssign = (slot: number, seen: Set<string>): boolean => {
    for (const item of items) {
      if (seen.has(item.id) || !usable(item.id, slots[slot])) continue;
      seen.add(item.id);
      const current = owner.get(item.id);
      if (current === undefined || tryAssign(current, seen)) {
        owner.set(item.id, slot);
        return true;
      }
    }
    return false;
  };
  for (let slot = 0; slot < slots.length; slot++) if (!tryAssign(slot, new Set())) return null;
  return new Map([...owner].map(([item, slot]) => [item, slots[slot]]));
}

export function planLeftovers(
  items: FridgeItem[], dishes: Dish[], answer: (item: string, dish: string) => number | undefined, limits: LeftoverLimits,
): LeftoverPlan {
  const p = (item: string, dish: string) => answer(item, dish) ?? 0;
  const usable = (item: string, dish: string) => p(item, dish) >= USABLE;
  const skipped: Record<string, string> = {};
  const candidates = dishes.filter(dish => {
    const available = items.filter(item => usable(item.id, dish.id)).length;
    if (available < dish.minItems) skipped[dish.id] = `Needs ${dish.minItems - available} more ingredient${dish.minItems - available === 1 ? "" : "s"}`;
    else if (dish.effort > limits.maxEffort) skipped[dish.id] = "Too much effort tonight";
    else if (dish.minutes > limits.maxMinutes) skipped[dish.id] = "Takes too long";
    else return true;
    return false;
  });
  let best: LeftoverPlan = { dishes: [], assignment: {}, minutes: 0, score: 0, skipped };
  for (let mask = 1; mask < 1 << candidates.length; mask++) {
    const chosen = candidates.filter((_, index) => mask & (1 << index));
    const minutes = chosen.reduce((sum, dish) => sum + dish.minutes, 0);
    if (chosen.length > limits.maxDishes || minutes > limits.maxMinutes) continue;
    const matched = matchSlots(chosen.flatMap(dish => Array(dish.minItems).fill(dish.id)), items, usable);
    if (!matched) continue;
    const assignment: Record<string, string> = Object.fromEntries(matched);
    for (const item of items) {
      if (assignment[item.id]) continue;
      const home = chosen.filter(dish => usable(item.id, dish.id)).sort((a, b) => p(item.id, b.id) - p(item.id, a.id))[0];
      if (home) assignment[item.id] = home.id;
    }
    const score = items.reduce((sum, item) => sum + (assignment[item.id] ? urgency(item.useBy) : 0), 0);
    const better = score > best.score
      || (score === best.score && best.dishes.length > 0 && (minutes < best.minutes || (minutes === best.minutes && chosen.length < best.dishes.length)));
    if (better) best = { dishes: chosen.map(dish => dish.id), assignment, minutes, score, skipped };
  }
  for (const dish of candidates) {
    if (!best.dishes.includes(dish.id)) skipped[dish.id] = best.dishes.length ? "Another combo uses more of the fridge" : "Doesn't fit the time budget";
  }
  return best;
}
