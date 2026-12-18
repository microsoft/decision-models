/** Application code for Carry-on Only: packs one bag from MD1's per-photo answers. */
import { USABLE } from "../frontend/client";
import type { Garment, GarmentAnswer, Slot } from "./types";

export const VOLUME: Record<Slot, number> = {
  top: 1, bottom: 2, dress: 1.5, outer: 4, shoes: 3, swim: 0.5, formal: 5, accessory: 1, sleep: 1.5,
};
export const CARRY_ON_CAPACITY = 20;

export function slotCaps(nights: number): Record<Slot, number> {
  return {
    top: Math.min(nights + 1, 5), bottom: Math.max(1, Math.ceil(nights / 2)), dress: 2, outer: 2,
    shoes: 2, swim: 2, formal: 1, accessory: 2, sleep: 1,
  };
}

/** Bulky items you can still bring by wearing or carrying them: one coat, one pair of shoes, one hat or helmet. */
/** Every trip needs at least this many everyday basics, even when MD1 finds none of them exciting. */
export const ESSENTIALS: Partial<Record<Slot, number>> = { top: 1, bottom: 1 };

export const WEARABLE: Partial<Record<Slot, number>> = { outer: 1, shoes: 1, accessory: 1 };

export interface PackingPlan {
  packed: string[];
  /** Too bulky to pack, but worn or carried onto the plane. */
  worn: string[];
  left: Record<string, string>;
  volume: number;
  capacity: number;
}

export function packCarryOn(garments: Garment[], answer: (id: string) => GarmentAnswer | undefined, nights: number): PackingPlan {
  const caps = slotCaps(nights);
  const counts: Partial<Record<Slot, number>> = {};
  const left: Record<string, string> = {};
  const packed: string[] = [];
  let volume = 0;
  const worn: string[] = [];
  const wornBySlot: Partial<Record<Slot, number>> = {};
  const known = garments.map(garment => ({ garment, answer: answer(garment.id) }))
    .filter((entry): entry is { garment: Garment; answer: GarmentAnswer } => entry.answer !== undefined);
  const useful = known.filter(({ garment, answer }) => {
    if (answer.usefulness >= 2) return true;
    left[garment.id] = "Not needed";
    return false;
  }).sort((a, b) => b.answer.usefulness - a.answer.usefulness || VOLUME[a.answer.slot] - VOLUME[b.answer.slot]);

  const take = (id: string, slot: Slot) => { counts[slot] = (counts[slot] ?? 0) + 1; packed.push(id); };
  for (const { garment, answer } of useful.filter(entry => entry.answer.packable < USABLE)) {
    if ((wornBySlot[answer.slot] ?? 0) < (WEARABLE[answer.slot] ?? 0)) {
      worn.push(garment.id);
      wornBySlot[answer.slot] = (wornBySlot[answer.slot] ?? 0) + 1;
      counts[answer.slot] = (counts[answer.slot] ?? 0) + 1;
    } else left[garment.id] = "Too bulky";
  }
  for (const { garment, answer } of useful.filter(entry => entry.answer.packable >= USABLE)) {
    if ((counts[answer.slot] ?? 0) >= caps[answer.slot]) left[garment.id] = `Enough ${slotLabel(answer.slot)}`;
    else if (volume + VOLUME[answer.slot] > CARRY_ON_CAPACITY) left[garment.id] = "Out of space";
    else {
      take(garment.id, answer.slot);
      volume += VOLUME[answer.slot];
    }
  }
  for (const [slot, need] of Object.entries(ESSENTIALS) as [Slot, number][]) {
    const fallback = known
      .filter(({ garment, answer }) => answer.slot === slot && answer.packable >= USABLE && answer.usefulness >= 1 && left[garment.id])
      .sort((a, b) => b.answer.usefulness - a.answer.usefulness);
    for (const { garment } of fallback) {
      if ((counts[slot] ?? 0) >= need || volume + VOLUME[slot] > CARRY_ON_CAPACITY) break;
      delete left[garment.id];
      take(garment.id, slot);
      volume += VOLUME[slot];
    }
  }
  return { packed, worn, left, volume, capacity: CARRY_ON_CAPACITY };
}

export function slotLabel(slot: Slot) {
  return ({ top: "tops", bottom: "bottoms", dress: "dresses", outer: "outerwear", shoes: "shoes", swim: "swimwear",
    formal: "formalwear", accessory: "accessories", sleep: "sleepwear" } as const)[slot];
}
