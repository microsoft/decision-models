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
