import { localProxy } from "@/lib/server/local-proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handler(request: Request, context: { params: Promise<{ path: string[] }> }) {
  return localProxy(request, (await context.params).path);
}

export { handler as GET, handler as POST };
