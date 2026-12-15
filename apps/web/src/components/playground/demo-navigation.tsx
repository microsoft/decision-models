"use client";

import * as Dialog from "@radix-ui/react-dialog";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X, ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { demos } from "@/lib/demos";

export function DemoStepper() {
  const pathname = usePathname();
  const index = demos.findIndex(demo => demo.href === pathname);
  if (index < 0 || demos.length < 2) return null;
  const previous = demos[(index + demos.length - 1) % demos.length];
  const next = demos[(index + 1) % demos.length];

  return (
    <div className="playground-demo-stepper" role="group" aria-label="Switch playground">
      <Link href={previous.href} className="icon-button" aria-label={`Previous playground: ${previous.title}`} title={`Previous: ${previous.title}`}>
        <ChevronLeft size={16} aria-hidden="true" />
      </Link>
      <Link href={next.href} className="icon-button" aria-label={`Next playground: ${next.title}`} title={`Next: ${next.title}`}>
        <ChevronRight size={16} aria-hidden="true" />
      </Link>
    </div>
  );
}

export function DemoNavigation() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button className="icon-button playground-menu" aria-label="Open demo navigation" title="Switch demo"><Menu size={18} aria-hidden="true" /></button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="playground-demo-backdrop" />
        <Dialog.Content className="playground-layout playground-demo-sidebar">
          <div className="playground-demo-sidebar-heading">
            <Dialog.Title>Demos</Dialog.Title>
            <Dialog.Close asChild><button className="icon-button" aria-label="Close demo navigation"><X size={18} aria-hidden="true" /></button></Dialog.Close>
          </div>
          <Dialog.Description>Switch experiments without returning to the catalog.</Dialog.Description>
          <nav aria-label="Demo navigation" className="playground-demo-list">
            {demos.map(demo => (
              <Link key={demo.id} href={demo.href} aria-current={pathname === demo.href ? "page" : undefined} onClick={event => {
                if (pathname === demo.href) event.preventDefault();
                setOpen(false);
              }}>
                <span className="playground-demo-icon" aria-hidden="true"><demo.icon size={18} /></span>
                <span><strong>{demo.title}</strong>{" "}<small>{demo.category}</small></span>
                {pathname === demo.href && <span className="playground-demo-current" aria-hidden="true">Current</span>}
              </Link>
            ))}
          </nav>
          <Link href="/demos" className="playground-demo-catalog" onClick={() => setOpen(false)}>All demos <ArrowUpRight size={14} aria-hidden="true" /></Link>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
