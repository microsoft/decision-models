import type { Metadata } from "next";
import { ImageClassifierLab } from "@/components/image-classifier/image-classifier-lab";

export const metadata: Metadata = { title: "Multimodal playground" };

export default async function ImageClassifierPage({ searchParams }: {
  searchParams: Promise<{ useCase?: string | string[] }>;
}) {
  const { useCase } = await searchParams;
  const initialUseCase = useCase === "food" || useCase === "fashion" || useCase === "bounding-boxes" ? useCase : "slide-quality";
  return <ImageClassifierLab initialUseCase={initialUseCase} />;
}
