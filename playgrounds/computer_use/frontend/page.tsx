import type { Metadata } from "next";
import { ComputerUseLab } from "@playgrounds/computer_use/frontend/computer-use-lab";

export const metadata: Metadata = { title: "Computer use" };

export default function ComputerUsePage() {
  return <ComputerUseLab />;
}
