import { post } from "../frontend/client";
import { potluckKey, type Guest, type PotluckAnswer } from "./types";

export async function askPotluck(guests: Guest[]) {
  const data = await post("potluck", { dishes: guests.map(({ id, text }) => ({ id, text })) }) as { answers: Record<string, PotluckAnswer> };
  return Object.fromEntries(guests.map(guest => [potluckKey(guest.text), data.answers[guest.id]]));
}
