import type { ReactNode } from "react";
import "@/components/playground/playground.css";

export default function PlaygroundLayout({ children }: { children: ReactNode }) {
  return <div className="playground-layout">{children}</div>;
}
