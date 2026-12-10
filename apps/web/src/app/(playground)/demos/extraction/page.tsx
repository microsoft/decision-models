import type { Metadata } from "next";
import { ExtractionLab } from "@/components/extraction/extraction-lab";

export const metadata: Metadata = { title: "Extraction playground" };

export default function ExtractionPage() {
  return <ExtractionLab />;
}
