import type { Metadata } from "next";
import { notFound } from "next/navigation";
import "@/components/playground/playground.css";
import { CarryOn } from "../carry_on/carry-on";
import { CozyNight } from "../cozy_night/cozy-night";
import { LeftoverRemix } from "../leftover_remix/leftover-remix";
import { Potluck } from "../potluck/potluck";
import { getHolidayDemo, holidayDemos } from "./demos";
import { HolidayFrame } from "./holiday-frame";
import "./holiday.css";

const views = { "leftover-remix": LeftoverRemix, "carry-on": CarryOn, "cozy-night": CozyNight, potluck: Potluck } as const;

export function generateStaticParams() {
  return holidayDemos.map(demo => ({ slug: demo.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const demo = getHolidayDemo((await params).slug);
  return { title: demo ? `${demo.title} · Holiday Playground` : "Holiday Playground" };
}

export default async function HolidayDemoPage({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ share?: string }>;
}) {
  const demo = getHolidayDemo((await params).slug);
  if (!demo) notFound();
  const View = views[demo.slug as keyof typeof views];
  return <HolidayFrame demo={demo} share={(await searchParams).share === "1"}><View /></HolidayFrame>;
}
