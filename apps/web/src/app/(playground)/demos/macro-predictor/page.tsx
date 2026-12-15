import { redirect } from "next/navigation";

export default function LegacyMacroPredictorPage() {
  redirect("/demos/image-classifier?useCase=food");
}
