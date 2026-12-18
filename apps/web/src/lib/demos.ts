import { z } from "zod";
import { Database, FlaskConical, GitPullRequest, Images, ListFilter, MonitorUp, ScanSearch, ShieldCheck, SlidersHorizontal, Snowflake } from "lucide-react";
import queryRouter from "../../../../playgrounds/query_router/playground.json";
import ticketRouter from "../../../../playgrounds/ticket_router/playground.json";
import firewall from "../../../../playgrounds/firewall/playground.json";
import codeReviewer from "../../../../playgrounds/code_reviewer/playground.json";
import onboarding from "../../../../playgrounds/product_onboarding/playground.json";
import sqlSearch from "../../../../playgrounds/sql_search/playground.json";
import computerUse from "../../../../playgrounds/computer_use/playground.json";
import multimodal from "../../../../playgrounds/image_classifier/playground.json";
import softwareFactory from "../../../../playgrounds/software_factory/playground.json";
import holiday from "../../../../playgrounds/holiday/playground.json";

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
  backend: z.string().nullable(),
  tests: z.array(z.string()),
}).strict();

export const demos = [
  { ...manifestSchema.parse(queryRouter), icon: ScanSearch },
  { ...manifestSchema.parse(ticketRouter), icon: ListFilter },
  { ...manifestSchema.parse(firewall), icon: ShieldCheck },
  { ...manifestSchema.parse(codeReviewer), icon: GitPullRequest },
  { ...manifestSchema.parse(onboarding), icon: SlidersHorizontal },
  { ...manifestSchema.parse(sqlSearch), icon: Database },
  { ...manifestSchema.parse(computerUse), icon: MonitorUp },
  { ...manifestSchema.parse(multimodal), icon: Images },
  { ...manifestSchema.parse(softwareFactory), icon: FlaskConical },
  { ...manifestSchema.parse(holiday), icon: Snowflake },
];
export const publicRepository = "https://github.com/microsoft/decision-models";
export const quickstartUrl = `${publicRepository}#local-playgrounds`;
export function sourceUrl(id: string) {
  const demo = demos.find(demo => demo.id === id);
  if (!demo) throw new Error(`Unknown playground: ${id}`);
  return `${publicRepository}/tree/main/${demo.source}`;
}
