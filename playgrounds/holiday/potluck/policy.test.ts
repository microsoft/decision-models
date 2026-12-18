import { describe, expect, it } from "vitest";
import { potluckSpread } from "./policy";
import type { PotluckAnswer } from "./types";

describe("potluckSpread", () => {
  it("makes six desserts and zero mains obvious", () => {
    const guests = Array.from({ length: 8 }, (_, index) => ({ id: `g${index}`, name: "", text: "" }));
    const course = ["dessert", "dessert", "dessert", "dessert", "dessert", "dessert", "snack", "drink"] as const;
    const spread = potluckSpread(guests, guest => ({ course: course[Number(guest.id.slice(1))], probabilities: {}, vegetarian: 1 } as PotluckAnswer), 12);
    expect(spread.counts.dessert).toBe(6);
    expect(spread.status.main).toBe("need");
    expect(spread.callouts[0].text).toBe("Need 2 more mains");
    expect(spread.callouts.some(callout => callout.text === "Dessert overflow: 6 for 12 people")).toBe(true);
    expect(spread.balance).toBeLessThan(50);
  });
});
