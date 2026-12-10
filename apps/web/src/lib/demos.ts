import { z } from "zod";
import { ScanSearch } from "lucide-react";
import queryRouter from "../../../../playgrounds/query-router/playground.json";

const manifestSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(1),
  description: z.string().min(1),
  href: z.string().startsWith("/demos/"),
  category: z.string().min(1),
  releaseStage: z.enum(["GA", "Preview"]),
  capabilities: z.array(z.string()),
  source: z.string().startsWith("playgrounds/"),
  frontend: z.string(),
  backend: z.string(),
  tests: z.array(z.string()),
}).strict();

export const demos = [{ ...manifestSchema.parse(queryRouter), icon: ScanSearch }];
export const publicRepository = "https://github.com/microsoft/decision-models";
export const quickstartUrl = `${publicRepository}#local-playgrounds`;
export function sourceUrl(id: string) {
  const demo = demos.find(demo => demo.id === id);
  if (!demo) throw new Error(`Unknown playground: ${id}`);
  return `${publicRepository}/tree/main/${demo.source}`;
}
