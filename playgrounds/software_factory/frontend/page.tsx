import type { Metadata } from "next";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { TddHub } from "./tdd-hub";
import { tddData } from "./data";

export const metadata: Metadata = { title: "Software Factory" };

export default async function TddPage() {
  const skill = await readFile(resolve(process.cwd(), "../../.github/skills/tdd-md1/SKILL.md"), "utf8");
  return <TddHub subdemos={tddData.subdemos} skill={skill} />;
}
