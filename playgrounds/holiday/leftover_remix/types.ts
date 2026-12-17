import catalogJson from "./catalog.json";
import { norm } from "../frontend/client";

export interface FridgeItem { id: string; name: string; emoji: string; useBy: number }
export interface Dish { id: string; name: string; emoji: string; needs: string; minutes: number; effort: number; minItems: number }

/** Preset fridge items and dish ideas. */
export const catalog = catalogJson as { fridge: FridgeItem[]; extras: FridgeItem[]; dishes: Dish[]; extraDishes: Dish[] };

export function leftoverKey(item: string, dish: string) {
  return `${norm(item)}|${norm(dish)}`;
}
