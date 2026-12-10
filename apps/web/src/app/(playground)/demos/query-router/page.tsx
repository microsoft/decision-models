import type { Metadata } from "next";
import { ClassifierLab } from "@/components/classifier/classifier-lab";

export const metadata: Metadata = { title: "Query router" };

export default function QueryRouterPage() {
  return <ClassifierLab />;
}
