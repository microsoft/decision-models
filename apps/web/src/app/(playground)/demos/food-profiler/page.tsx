import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Food Profiler" };

export default function FoodProfilerPage() {
  redirect("/demos/image-classifier?useCase=food");
}
