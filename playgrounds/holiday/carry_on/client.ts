import { post } from "../frontend/client";
import { carryOnKey, garmentImage, type Garment, type GarmentAnswer, type Trip } from "./types";

async function dataUrl(src: string) {
  const blob = await (await fetch(src)).blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Could not read a closet photo."));
    reader.readAsDataURL(blob);
  });
}

export async function askCarryOn(garments: (Garment & { image?: string })[], trip: Pick<Trip, "purpose" | "nights">) {
  const payload = await Promise.all(garments.map(async garment => ({
    id: garment.id, name: garment.name, image: garment.image ?? await dataUrl(garmentImage(garment.id)),
  })));
  const data = await post("carry-on", { trip, garments: payload }) as { answers: Record<string, GarmentAnswer> };
  return Object.fromEntries(garments.map(garment => [carryOnKey(garment.id, trip), data.answers[garment.id]]));
}
