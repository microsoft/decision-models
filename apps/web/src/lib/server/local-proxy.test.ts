// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { localProxy } from "./local-proxy";

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

function request(headers: Record<string, string> = {}, body = "{}") {
  return new Request("http://127.0.0.1:3005/api/backend/classifier/classify", {
    method: "POST", body,
    headers: { Host: "127.0.0.1:3005", "Content-Type": "application/json", ...headers },
  });
}

it("blocks cross-origin, wrong host, non-JSON, large and unknown requests before dispatch", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const blockedHeaders: Record<string, string>[] = [
    { Origin: "https://other.example" },
    { Host: "other.example:3005" },
    { "Sec-Fetch-Site": "cross-site" },
  ];
  for (const headers of blockedHeaders) {
    expect((await localProxy(request(headers), ["classifier", "classify"])).status).toBe(403);
  }
  expect((await localProxy(request({ "Content-Type": "text/plain" }), ["classifier", "classify"])).status).toBe(415);
  expect((await localProxy(request({}, "x".repeat(300001)), ["classifier", "classify"])).status).toBe(413);
  expect((await localProxy(request(), ["admin"])).status).toBe(404);
  expect((await localProxy(request(), ["extraction", "extract"])).status).toBe(404);
  expect((await localProxy(request(), ["image-classifier", "boxes"])).status).toBe(404);
  expect(fetch).not.toHaveBeenCalled();
});

it("forwards locally without identity or quota headers and preserves errors and timing", async () => {
  const fetch = vi.fn().mockResolvedValueOnce(Response.json({ results: [] }, {
    headers: { "Server-Timing": "pi;dur=12.5" },
  })).mockResolvedValueOnce(Response.json({
    detail: "Configure Foundry.", code: "foundry_not_configured",
  }, { status: 503 }));
  vi.stubGlobal("fetch", fetch);
  const response = await localProxy(request({ "X-Pi-User": "untrusted" }), ["classifier", "classify"]);
  expect(await response.json()).toEqual({ results: [], pi_elapsed_ms: 12.5 });
  expect(fetch).toHaveBeenCalledWith("http://127.0.0.1:8000/api/classifier/classify", expect.objectContaining({
    headers: { "Content-Type": "application/json", Origin: "http://127.0.0.1:3005" },
    cache: "no-store", redirect: "error",
  }));
  const error = await localProxy(request(), ["classifier", "classify"]);
  expect(error.status).toBe(503);
  expect(await error.json()).toEqual({ detail: "Configure Foundry.", code: "foundry_not_configured" });
});

it("supports configured ports and rejects malformed backend responses", async () => {
  vi.stubEnv("WEB_PORT", "3306");
  vi.stubEnv("API_PORT", "8306");
  const fetch = vi.fn().mockResolvedValue(new Response("not JSON"));
  vi.stubGlobal("fetch", fetch);
  const response = await localProxy(request({ Host: "127.0.0.1:3306" }), ["classifier", "classify"]);
  expect(response.status).toBe(502);
  expect(fetch.mock.calls[0][0]).toBe("http://127.0.0.1:8306/api/classifier/classify");
});

it("streams admitted batch results without buffering as JSON", async () => {
  const events = '{"type":"result","id":"one","error":"Configure Foundry."}\n{"type":"done"}\n';
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(events, {
    headers: { "Content-Type": "application/x-ndjson" },
  })));
  const response = await localProxy(request(), ["code-reviewer", "batch"]);
  expect(response.headers.get("content-type")).toBe("application/x-ndjson");
  expect(await response.text()).toBe(events);
});

it("allows larger image input without increasing text-route limits", async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ results: [] }));
  vi.stubGlobal("fetch", fetch);
  const body = JSON.stringify({ image: "x".repeat(300001) });
  expect((await localProxy(request({}, body), ["image-classifier", "classify"])).status).toBe(200);
  expect((await localProxy(request({}, body), ["firewall", "evaluate"])).status).toBe(413);
  expect(fetch).toHaveBeenCalledOnce();
});
