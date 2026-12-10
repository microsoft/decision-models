import { afterEach, describe, expect, it, vi } from "vitest";
import { request } from "./backend";

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("shared backend request transport", () => {
  it("preserves the proxy URL, headers, no-store policy and caller cancellation", async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ demos: [] }));
    vi.stubGlobal("fetch", fetch);
    const timeout = vi.spyOn(AbortSignal, "timeout");
    const abort = new AbortController();
    await expect(request("demos", { signal: abort.signal, headers: { Accept: "application/json" } }))
      .resolves.toEqual({ demos: [] });
    expect(fetch).toHaveBeenCalledWith("/api/backend/demos", expect.objectContaining({
      cache: "no-store", headers: { "Content-Type": "application/json", Accept: "application/json" },
    }));
    expect(timeout).toHaveBeenCalledWith(300_000);
    abort.abort();
    expect(fetch.mock.calls[0][1].signal.aborted).toBe(true);
  });

  it("retains bounded errors for empty responses, backend failures and unavailable transport", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    fetch.mockResolvedValue(Response.json(null));
    await expect(request("demos")).rejects.toThrow("The backend returned an empty response.");
    fetch.mockResolvedValue(Response.json({ detail: "Invalid request" }, { status: 422 }));
    await expect(request("demos")).rejects.toThrow("Invalid request");
    fetch.mockResolvedValue(new Response("unavailable", { status: 503 }));
    await expect(request("demos")).rejects.toThrow("Request failed (503). Please try again.");
    fetch.mockRejectedValue(new Error("private network detail"));
    await expect(request("demos")).rejects.toThrow("Cannot reach the backend. Check that the API is running, then retry.");
  });
});
