import { z } from "zod";

const portSchema = z.coerce.number().int().min(1024).max(65535);
const MAX_BODY_BYTES = 300_000;

const routes = new Map([
  ["health", "GET"],
  ["configuration", "GET"],
  ["classifier/prompts", "GET"],
  ["classifier/classify", "POST"],
]);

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
          if (size > MAX_BODY_BYTES) {
            await reader.cancel();
            return Response.json({ detail: "Request exceeds 300 KB." }, { status: 413 });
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
