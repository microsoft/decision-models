// @vitest-environment node
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ask } from "../../../.github/skills/tdd-md1/kit/md1";
import { calibrate } from "../../../.github/skills/tdd-md1/kit/calibrate";
import { defineCheck } from "../../../.github/skills/tdd-md1/kit/checks";
import { tddData } from "./data";

let workdir: string;
beforeEach(() => {
  workdir = mkdtempSync(join(tmpdir(), "decision-models-skill-"));
  vi.stubEnv("MD1_WORKDIR", workdir);
  vi.stubEnv("MD1_ENDPOINT", "https://example.test/systemone");
  vi.stubEnv("MD1_DEPLOYMENT", "offline-test");
  vi.stubEnv("MD1_API_KEY", "offline-test-key");
  vi.stubEnv("MD1_CACHE", "on");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  rmSync(workdir, { recursive: true, force: true });
});

it("sends Foundry image references and reuses a cached answer without another call", async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json({ model: "offline-test", answers: { legible: { type: "noul", noul: 0.95 } } }));
  vi.stubGlobal("fetch", fetcher);
  const shot = tddData.subdemos[0].lanes.md1?.shots.find((s) => s.viewport.startsWith("1280"));
  if (!shot) throw new Error("Missing published screenshot");
  const input = {
    state: { screen: "game" },
    images: [readFileSync(resolve(process.cwd(), "public", shot.src.slice(1)))],
    questions: { legible: { type: "noul" as const, instructions: "Is the HUD legible?", criteria: { true: "Legible", false: "Not legible" } } },
  };
  expect((await ask(input)).cached).toBe(false);
  const wire = JSON.parse(fetcher.mock.calls[0][1].body);
  expect(wire.state.images).toEqual(["image:image-1"]);
  expect(wire.assets["image-1"].type).toBe("image");
  expect((await ask(input)).cached).toBe(true);
  expect(fetcher).toHaveBeenCalledTimes(1);
});

it("calibrates a frozen check against both conforming and violating fixtures offline", async () => {
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    return Response.json({ model: "offline-test", answers: { legible: { type: "noul", noul: body.state.readable ? 0.95 : 0.05 } } });
  }));
  const check = defineCheck({
    id: "legible", version: 1, requirements: ["Readable HUD"],
    question: { type: "noul", instructions: "Is the HUD legible?", criteria: { true: "Legible", false: "Not legible" } },
    pass: { noulAtLeast: 0.7 },
  });
  const report = await calibrate(check, [
    { name: "readable", expect: "pass", why: "Clear HUD", state: { readable: true } },
    { name: "unreadable", expect: "fail", why: "Occluded HUD", state: { readable: false } },
  ], { outDir: join(workdir, "calibration") });
  expect(report.calibrated).toBe(true);
  expect(report.fixtures.map((f) => f.pass)).toEqual([true, false]);
  expect(JSON.parse(readFileSync(join(workdir, "calibration/legible.json"), "utf8")).calibrated).toBe(true);
});
