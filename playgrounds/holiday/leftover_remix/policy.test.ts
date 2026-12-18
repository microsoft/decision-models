import { describe, expect, it } from "vitest";
import { planLeftovers } from "./policy";
import type { Dish, FridgeItem } from "./types";

const item = (id: string, useBy = 5): FridgeItem => ({ id, name: id, emoji: "", useBy });
const dish = (id: string, minItems = 2, minutes = 20, effort = 1): Dish => ({ id, name: id, emoji: "", needs: "", minutes, effort, minItems });

describe("planLeftovers", () => {
  it("never gives one fridge item to two dishes and prefers using items that expire soonest", () => {
    const items = [item("rice", 1), item("egg"), item("turkey", 2), item("bread", 1)];
    const usable: Record<string, string[]> = {
      "fried-rice": ["rice", "egg", "turkey"], sandwich: ["bread", "turkey"], omelet: ["egg", "turkey"],
    };
    const plan = planLeftovers(items, [dish("fried-rice"), dish("sandwich"), dish("omelet")],
      (i, d) => (usable[d].includes(i) ? 0.9 : 0.1), { maxMinutes: 60, maxEffort: 3, maxDishes: 2 });
    expect(plan.dishes.sort()).toEqual(["fried-rice", "sandwich"]);
    expect(Object.keys(plan.assignment).sort()).toEqual(["bread", "egg", "rice", "turkey"]);
    expect(plan.assignment.bread).toBe("sandwich");
  });

  it("respects the time, effort and dish budgets and explains what was skipped", () => {
    const items = [item("a"), item("b"), item("c"), item("d")];
    const plan = planLeftovers(items, [dish("quick", 2, 15), dish("slow", 2, 90), dish("fussy", 2, 20, 3), dish("short", 3)],
      (i, d) => (d === "short" && i !== "a" ? 0.1 : 0.9), { maxMinutes: 30, maxEffort: 2, maxDishes: 3 });
    expect(plan.dishes).toEqual(["quick"]);
    expect(plan.skipped).toMatchObject({ slow: "Takes too long", fussy: "Too much effort tonight", short: "Needs 2 more ingredients" });
  });
});
