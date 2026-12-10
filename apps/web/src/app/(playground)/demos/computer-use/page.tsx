import type { Metadata } from "next";
import { ComputerUseLab } from "@/components/demos/computer-use/computer-use-lab";

export const metadata: Metadata = { title: "Computer use" };

export default function ComputerUsePage() {
  return <ComputerUseLab />;
}
