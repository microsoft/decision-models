import { describe, expect, it } from "vitest";
import { packCarryOn } from "./policy";
import type { GarmentAnswer } from "./types";

describe("packCarryOn", () => {
  const garments = ["puffer", "parka", "boots", "sweater", "tee", "swim"].map(id => ({ id, name: id }));
  const answers: Record<string, GarmentAnswer> = {
    puffer: { packable: 0.1, usefulness: 4, slot: "outer" },
    boots: { packable: 0.2, usefulness: 3, slot: "shoes" },
    parka: { packable: 0.1, usefulness: 3.5, slot: "outer" },
    sweater: { packable: 0.9, usefulness: 3.6, slot: "top" },
    tee: { packable: 0.95, usefulness: 2.4, slot: "top" },
    swim: { packable: 1, usefulness: 0.3, slot: "swim" },
  };

  it("wears one bulky coat and pair of shoes, packs useful items, and leaves the rest with a reason", () => {
    const plan = packCarryOn(garments, id => answers[id], 3);
    expect(plan.worn).toEqual(["puffer", "boots"]);
    expect(plan.packed).toEqual(["sweater", "tee"]);
    expect(plan.left).toEqual({ parka: "Too bulky", swim: "Not needed" });
  });

  it("still packs a basic top and bottom when MD1 finds them only mildly useful", () => {
    const plan = packCarryOn([{ id: "suit", name: "" }, { id: "tee", name: "" }, { id: "jeans", name: "" }, { id: "hoodie", name: "" }], id => ({
      suit: { packable: 0.9, usefulness: 3.8, slot: "formal" }, tee: { packable: 1, usefulness: 1.3, slot: "top" },
      jeans: { packable: 1, usefulness: 1.6, slot: "bottom" }, hoodie: { packable: 1, usefulness: 0.4, slot: "top" },
    } as Record<string, GarmentAnswer>)[id], 3);
    expect(plan.packed).toEqual(["suit", "tee", "jeans"]);
    expect(plan.left).toEqual({ hoodie: "Not needed" });
  });

  it("caps tops by trip length", () => {
    const plan = packCarryOn(garments, id => answers[id], 0);
    expect(plan.packed).toEqual(["sweater"]);
    expect(plan.left.tee).toBe("Enough tops");
  });
});
