import catalogJson from "./catalog.json";
import { norm } from "../frontend/client";

export interface Garment { id: string; name: string }
export interface Trip { id: string; title: string; emoji: string; purpose: string; nights: number }
export const slots = ["top", "bottom", "dress", "outer", "shoes", "swim", "formal", "accessory", "sleep"] as const;
export type Slot = (typeof slots)[number];
export interface GarmentAnswer { packable: number; usefulness: number; slot: Slot }

/** Preset closet (photos in apps/web/public/holiday/closet) and trips. */
export const catalog = catalogJson as { garments: Garment[]; trips: Trip[] };

export function garmentImage(id: string) {
  return `/holiday/closet/${id}.jpg`;
}

export function carryOnKey(garmentId: string, trip: Pick<Trip, "purpose" | "nights">) {
  return `${garmentId}|${norm(trip.purpose)}|${trip.nights}`;
}
