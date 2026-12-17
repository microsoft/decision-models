import { z } from "zod";

const portSchema = z.coerce.number().int().min(1024).max(65535);
const MAX_BODY_BYTES = 300_000;
const imageRoutes = new Set([
  "image-classifier/classify",
  "macro-predictor/classify", "macro-predictor/predict",
  "holiday/carry-on",
]);

const routes = new Map([
  ["health", "GET"],
  ["configuration", "GET"],
  ["classifier/prompts", "GET"],
  ["classifier/classify", "POST"],
  ["computer/decide", "POST"],
  ["computer-use/decision", "POST"],
  ["sql-search/corpus", "GET"],
  ["sql-search/query", "POST"],
  ["sql-search/cancel", "POST"],
  ["image-classifier/classify", "POST"],
  ["macro-predictor/profile", "GET"],
  ["macro-predictor/sample", "POST"],
  ["macro-predictor/reference", "POST"],
  ["macro-predictor/classify", "POST"],
  ["macro-predictor/predict", "POST"],
  ["holiday/leftovers", "POST"],
  ["holiday/cozy", "POST"],
  ["holiday/potluck", "POST"],
  ["holiday/carry-on", "POST"],
]);
for (const profile of ["ticket-router", "firewall", "code-reviewer", "product-onboarding"]) {
  routes.set(`${profile}/profile`, "GET");
  for (const action of ["evaluate", "policy", "batch"]) routes.set(`${profile}/${action}`, "POST");
}

export async function localProxy(request: Request, path: string[]) {
  const route = path.join("/");
  if (!routes.has(route)) return Response.json({ detail: "Unknown endpoint." }, { status: 404 });
  if (routes.get(route) !== request.method) {
    return Response.json({ detail: "Method not allowed." }, { status: 405 });
  }
  const webPort = portSchema.parse(process.env.WEB_PORT ?? "3005");
  const apiPort = portSchema.parse(process.env.API_PORT ?? "8000");
  const origin = `http://127.0.0.1:${webPort}`;
  if (request.headers.get("host") !== `127.0.0.1:${webPort}`
    || request.headers.get("sec-fetch-site") === "cross-site"
    || (request.headers.has("origin") && request.headers.get("origin") !== origin)) {
    return Response.json({ detail: "Requests must come from the local playground origin." }, { status: 403 });
  }

  let body: Uint8Array | undefined;
  const maxBytes = imageRoutes.has(route) ? 32 * 1024 * 1024 : MAX_BODY_BYTES;
  if (request.method === "POST") {
    if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
      return Response.json({ detail: "Use application/json." }, { status: 415 });
    }
    const reader = request.body?.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    if (reader) {
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > maxBytes) {
            await reader.cancel();
            return Response.json({ detail: "Request body too large." }, { status: 413 });
          }
          chunks.push(value);
        }
      } finally {
        reader.releaseLock();
      }
    }
    body = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
  }

  const timeout = AbortSignal.timeout(300_000);
  let response: Response;
  try {
    response = await fetch(`http://127.0.0.1:${apiPort}/api/${route}`, {
      method: request.method,
      headers: { "Content-Type": "application/json", Origin: origin },
      ...(body ? { body: new TextDecoder().decode(body) } : {}),
      signal: AbortSignal.any([request.signal, timeout]),
      cache: "no-store",
      redirect: "error",
    });
  } catch (error) {
    if (request.signal.aborted) throw error;
    if (!(error instanceof TypeError) && !(error instanceof DOMException)) throw error;
    console.warn("Local API connection failed:", error.name);
    return Response.json({
      detail: timeout.aborted ? "The local API timed out." : "Cannot reach the local API. Start make dev and retry.",
    }, { status: timeout.aborted ? 504 : 502 });
  }
  if (response.ok && route.endsWith("/batch")) {
    if (!response.headers.get("content-type")?.startsWith("application/x-ndjson")) {
      await response.body?.cancel();
      return Response.json({ detail: "The local API returned an invalid batch stream." }, { status: 502 });
    }
    return new Response(response.body, {
      status: response.status,
      headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" },
    });
  }
  let data: unknown;
  try {
    data = await response.json();
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return Response.json({ detail: "The local API returned invalid JSON." }, { status: 502 });
  }
  if (data === null || typeof data !== "object") {
    return Response.json({ detail: "The local API returned an invalid response." }, { status: 502 });
  }
  const timing = response.headers.get("server-timing")?.match(/(?:^|,)\s*pi;dur=(\d+(?:\.\d+)?)/);
  const result = response.ok && !Array.isArray(data) && timing
    ? { ...data, pi_elapsed_ms: Number(timing[1]) } : data;
  return Response.json(result, {
    status: response.status,
    headers: { "Cache-Control": "no-store" },
  });
}
