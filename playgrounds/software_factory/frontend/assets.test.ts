// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { expect, it } from "vitest";
import { tddData } from "./data";
import type { LaneTests } from "./types";

it("ships every published lane, screenshot, test source, and app entry dependency", () => {
  const asset = (url: string) => {
    expect(url).toMatch(/^\/tdd\/[a-z0-9-]+\/(?:baseline|md1)-s\d+\//);
    const file = resolve(process.cwd(), "public", url.slice(1));
    expect(existsSync(file), url).toBe(true);
    return file;
  };
  for (const subdemo of tddData.subdemos) {
    for (const id of ["baseline", "md1"] as const) {
      const lane = subdemo.lanes[id];
      expect(lane, `${subdemo.slug}/${id}`).toBeDefined();
      if (!lane) throw new Error(`Missing ${id} build`);
      const entry = asset(lane.appUrl);
      for (const match of readFileSync(entry, "utf8").matchAll(/\b(?:src|href)="([^"]+)"/g)) {
        if (match[1].startsWith("data:") || match[1].startsWith("#")) continue;
        expect(existsSync(resolve(dirname(entry), match[1])), `${lane.appUrl}: ${match[1]}`).toBe(true);
      }
      for (const shot of lane.shots) asset(shot.src);
      const tests: LaneTests = JSON.parse(readFileSync(asset(lane.testsUrl), "utf8"));
      expect(Object.keys(tests.sources).length).toBeGreaterThan(0);
      expect(Array.isArray(tests.calibration)).toBe(true);
    }
  }
});
