import Link from "next/link";
import { ArrowLeft, Code2 } from "lucide-react";
import type { ReactNode } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { sourceUrl } from "@/lib/demos";
import "./tdd.css";

export default function SoftwareFactoryLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="tdd-community-header">
        <Link href="/"><ArrowLeft size={14} aria-hidden="true" /> Community Resources</Link>
        <nav aria-label="Software Factory navigation">
          <a href={sourceUrl("software-factory")}><Code2 size={15} aria-hidden="true" /> Source</a>
          <ThemeToggle />
        </nav>
      </header>
      <main id="main">{children}</main>
    </>
  );
}
