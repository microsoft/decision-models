import type { Metadata } from "next";
import { DecisionLab } from "@/components/decision-labs/decision-lab";

export const metadata: Metadata = { title: "Code reviewer" };

export default function CodeReviewerPage() {
  return <DecisionLab id="code-reviewer" />;
}
