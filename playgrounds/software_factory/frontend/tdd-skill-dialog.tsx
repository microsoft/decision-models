"use client";

import type { ReactNode } from "react";
import { FlaskConical } from "lucide-react";
import { SkillDialog } from "./skill-dialog";

export function TddSkillDialog({ skill, trigger }: { skill: string; trigger?: ReactNode }) {
  return (
    <SkillDialog
      skill={skill}
      trigger={trigger}
      name="Decision-Driven Development"
      path=".github/skills/tdd-md1/SKILL.md"
      tagline={<>From plain-text plans<br />to calibrated tests.</>}
      description="Turn plain-text requirements into a test suite where code checks what it can and calibrated MD1 checks cover visuals, feel, and unstructured data. Includes a TypeScript kit for Playwright."
      icon={FlaskConical}
      badges={<><span className="decision-noul">Code</span><span className="decision-choice">MD1 check</span><span className="decision-score">Journey</span></>}
    />
  );
}
