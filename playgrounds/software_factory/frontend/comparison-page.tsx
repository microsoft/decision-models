import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TddCompare } from "./tdd-compare";
import { getSubdemo, tddData } from "./data";

export const dynamicParams = false;

export function generateStaticParams() {
  return tddData.subdemos.map((s) => ({ slug: s.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const subdemo = getSubdemo((await params).slug);
  return { title: subdemo ? `${subdemo.title} · Software Factory` : "Software Factory" };
}

export default async function TddSubdemoPage({ params }: { params: Promise<{ slug: string }> }) {
  const subdemo = getSubdemo((await params).slug);
  if (!subdemo) notFound();
  return <TddCompare subdemo={subdemo} />;
}
