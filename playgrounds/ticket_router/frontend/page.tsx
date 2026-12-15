import type { Metadata } from "next";
import { DecisionLab } from "@/components/decision-labs/decision-lab";

export const metadata: Metadata = { title: "Ticket router" };

export default function TicketRouterPage() {
  return <DecisionLab id="ticket-router" />;
}
