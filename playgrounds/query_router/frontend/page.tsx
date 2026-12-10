import type { Metadata } from "next";
import { ClassifierLab } from "@playgrounds/query_router/frontend/classifier-lab";

export const metadata: Metadata = { title: "Query router" };

export default function QueryRouterPage() {
  return <ClassifierLab />;
}
