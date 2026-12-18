import type { Metadata } from "next";
import "@/components/playground/playground.css";
import { HolidayHub } from "./holiday-hub";
import "./holiday.css";

export const metadata: Metadata = { title: "Holiday Playground" };

export default async function HolidayPage({ searchParams }: { searchParams: Promise<{ share?: string }> }) {
  return <HolidayHub share={(await searchParams).share === "1"} />;
}
