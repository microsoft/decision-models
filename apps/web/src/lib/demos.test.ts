// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import manifest from "../../../../playgrounds/query_router/playground.json";
import { demos, sourceUrl } from "./demos";
import { skills } from "./skills";

it("registers an implemented playground with resolvable public source and test paths", () => {
  expect(demos[0].href).toBe("/demos/query-router");
  for (const path of [manifest.source, manifest.frontend, manifest.backend, ...manifest.tests]) {
    expect(existsSync(resolve(process.cwd(), "../..", path)), path).toBe(true);
  }
  expect(sourceUrl(manifest.id)).toBe("https://github.com/microsoft/decision-models/tree/main/playgrounds/query_router");
  expect(() => sourceUrl("missing")).toThrow("Unknown playground");
});

it("links every playground to its implementation and domain tests", () => {
  expect(new Set(demos.map(demo => demo.id)).size).toBe(demos.length);
  for (const demo of demos) {
    expect(demo.source).toMatch(/^playgrounds\/[a-z][a-z0-9_]*$/);
    expect(demo.frontend).toBe(`${demo.source}/frontend/page.tsx`);
    if (demo.backend !== null) expect(demo.backend.startsWith(`${demo.source}/backend/`)).toBe(true);
    else expect(demo.capabilities).toContain("static-showcase");
    expect(demo.tests.length).toBeGreaterThan(0);
    for (const path of demo.tests) expect(path.startsWith(`${demo.source}/`), path).toBe(true);
    for (const path of [`${demo.source}/README.md`, demo.frontend, ...(demo.backend ? [demo.backend] : []), ...demo.tests]) {
      expect(existsSync(resolve(process.cwd(), "../..", path)), path).toBe(true);
    }
    expect(sourceUrl(demo.id)).toContain(`/tree/main/${demo.source}`);
  }
});

it("links each catalog skill to a complete skill folder with matching metadata", () => {
  expect(new Set(skills.map(skill => skill.id)).size).toBe(skills.length);
  for (const skill of skills) {
    expect(skill.id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    const path = resolve(process.cwd(), "../..", `.github/skills/${skill.id}/SKILL.md`);
    const content = readFileSync(path, "utf8");
    expect(content).toMatch(new RegExp(`^---\\r?\\nname: ${skill.id}\\r?\\n`));
    expect(content).toMatch(/\r?\ndescription: /);
  }
  expect(existsSync(resolve(process.cwd(), "../../docs/adding-a-skill.md"))).toBe(true);
});
