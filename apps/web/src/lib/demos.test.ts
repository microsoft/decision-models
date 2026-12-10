// @vitest-environment node
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import manifest from "../../../../playgrounds/query-router/playground.json";
import { demos, sourceUrl } from "./demos";

it("registers an implemented playground with resolvable public source and test paths", () => {
  expect(demos[0].href).toBe("/demos/query-router");
  for (const path of [manifest.source, manifest.frontend, manifest.backend, ...manifest.tests]) {
    expect(existsSync(resolve(process.cwd(), "../..", path)), path).toBe(true);
  }
  expect(sourceUrl(manifest.id)).toBe("https://github.com/microsoft/decision-models/tree/main/playgrounds/query-router");
  expect(() => sourceUrl("missing")).toThrow("Unknown playground");
});

it("registers every migrated playground with a source guide and working entry points", () => {
  expect(new Set(demos.map(demo => demo.id)).size).toBe(demos.length);
  for (const demo of demos) {
    for (const path of [`${demo.source}/README.md`, demo.frontend, demo.backend, ...demo.tests]) {
      expect(existsSync(resolve(process.cwd(), "../..", path)), path).toBe(true);
    }
    expect(sourceUrl(demo.id)).toContain(`/tree/main/${demo.source}`);
  }
});
