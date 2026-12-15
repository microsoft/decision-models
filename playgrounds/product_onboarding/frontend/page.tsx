import type { Metadata } from "next";
import { DecisionLab } from "@/components/decision-labs/decision-lab";

export const metadata: Metadata = { title: "Product Onboarding" };

export default function ProductOnboardingPage() {
  return <DecisionLab id="product-onboarding" />;
}
