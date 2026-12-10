export class BackendError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
    this.name = "BackendError";
  }
}

export function piCallLatency(value: unknown): number | undefined {
  if (typeof value !== "object" || value === null || !("pi_elapsed_ms" in value)) return undefined;
  const timing = value.pi_elapsed_ms;
  return typeof timing === "number" && Number.isFinite(timing) && timing >= 0 ? timing : undefined;
}

export function piServerTiming(headers: Headers): number | undefined {
  const match = headers.get("server-timing")?.match(/(?:^|,)\s*pi;dur=(\d+(?:\.\d+)?)(?:\s*(?:;|,|$))/);
  const timing = match ? Number(match[1]) : undefined;
  return timing !== undefined && Number.isFinite(timing) ? timing : undefined;
}

export async function streamRequest(
  path: string,
  body: unknown,
  onEvent: (event: unknown) => void,
  signal: AbortSignal,
) {
  if (!/^(ticket-router|firewall|code-reviewer|product-onboarding)\/batch$/.test(path)) {
    throw new Error("Streaming retries require an idempotent batch endpoint.");
  }
  const timeout = AbortSignal.timeout(300_000);
  const combinedSignal = AbortSignal.any([signal, timeout]);
  const serializedBody = JSON.stringify(body);
  // Reconnecting uses the same execution ID; the backend never dispatches an admitted batch twice.
  for (let attempt = 0; attempt < 2; attempt++) {
    combinedSignal.throwIfAborted();
    let transportFailure = false;
    try {
      let response: Response;
      try {
        response = await fetch(`/api/backend/${path}`, {
          method: "POST", body: serializedBody, signal: combinedSignal,
          headers: { "Content-Type": "application/json" }, cache: "no-store",
        });
      } catch (error) {
        transportFailure = error instanceof TypeError;
        throw error;
      }
      if (!response.ok) {
        if (attempt === 0 && [502, 503, 504].includes(response.status)) {
          await response.body?.cancel();
          continue;
        }
        const data: unknown = await response.json();
        const message = typeof data === "object" && data !== null && "detail" in data
          && typeof data.detail === "string" ? data.detail : `Request failed (${response.status}).`;
        throw new BackendError(message, response.status);
      }
      if (!response.body) throw new Error("The backend returned an empty stream.");
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffered = "", complete = false;
      let readerFailed = false;
      try {
        while (true) {
          let chunk: ReadableStreamReadResult<Uint8Array>;
          try {
            chunk = await reader.read();
          } catch (error) {
            readerFailed = true;
            transportFailure = error instanceof TypeError;
            throw error;
          }
          const { done, value } = chunk;
          buffered += decoder.decode(value, { stream: !done });
          let newline: number;
          while ((newline = buffered.indexOf("\n")) >= 0) {
            if (newline > 1_000_000) throw new Error("The backend stream exceeded its event limit.");
            const line = buffered.slice(0, newline);
            buffered = buffered.slice(newline + 1);
            if (!line.trim()) continue;
            const event: unknown = JSON.parse(line);
            if (typeof event === "object" && event !== null && "type" in event
              && event.type === "done") complete = true;
            onEvent(event);
          }
          if (buffered.length > 1_000_000) throw new Error("The backend stream exceeded its event limit.");
          if (done) break;
        }
      } finally {
        try { if (!readerFailed) await reader.cancel(); } finally { reader.releaseLock(); }
      }
      if (complete && !buffered.trim()) return;
      if (attempt === 1) throw new Error("The admitted batch stream ended before completion.");
    } catch (error) {
      if (combinedSignal.aborted || !transportFailure || attempt === 1) throw error;
    }
  }
}

export async function request(path: string, options: RequestInit = {}): Promise<unknown> {
  const timeout = AbortSignal.timeout(300_000);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  let response: Response;
  try {
    response = await fetch(`/api/backend/${path}`, {
      ...options,
      signal,
      headers: { "Content-Type": "application/json", ...options.headers },
      cache: "no-store",
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new Error(timeout.aborted ? "The request timed out. Pause and try again." : "Cannot reach the backend. Check that the API is running, then retry.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new BackendError(
      typeof data?.detail === "string" ? data.detail : `Request failed (${response.status}). Please try again.`,
      response.status,
      typeof data?.code === "string" ? data.code : undefined,
    );
  }
  if (!data) throw new Error("The backend returned an empty response.");
  return data;
}
