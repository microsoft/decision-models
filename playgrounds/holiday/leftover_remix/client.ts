import { post } from "../frontend/client";
import { leftoverKey, type Dish, type FridgeItem } from "./types";

export async function askLeftovers(items: FridgeItem[], dishes: Dish[]) {
  const data = await post("leftovers", {
    items: items.map(({ id, name }) => ({ id, name })),
    dishes: dishes.map(({ id, name, needs }) => ({ id, name, needs })),
  }) as { answers: Record<string, Record<string, number>> };
  const out: Record<string, number> = {};
  for (const item of items) for (const dish of dishes) out[leftoverKey(item.name, dish.name)] = data.answers[item.id][dish.id];
  return out;
}
