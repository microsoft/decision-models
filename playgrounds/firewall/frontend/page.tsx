import type { Metadata } from "next";
import { DecisionLab } from "@/components/decision-labs/decision-lab";

export const metadata: Metadata = { title: "Firewall" };

export default function FirewallPage() {
  return <DecisionLab id="firewall" />;
}
