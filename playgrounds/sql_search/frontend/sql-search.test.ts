import { afterEach, describe, expect, it, vi } from "vitest";
import { cancelSQL, displayCell, executeSQL, sqlQuestionsSchema } from "./sql-search";

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const id = "11111111-1111-4111-8111-111111111111";
const questions = {
  match: { type: "noul" as const, instructions: "Custom matching policy.",
    criteria: { true: "Supports the condition.", false: "Does not support the condition." } },
};
const result = {
  execution_id: id, columns: [{ name: "p", type: "DOUBLE" }], rows: [[0.8]],
  truncated: false, elapsed_ms: 20, evaluated_pairs: 1, cache_hits: 0, requests: 1,
  usage: [{ input_tokens: 10 }], provider: "pi", model: "test", question_version: "sql-noul-v2",
  question_hash: "a".repeat(64), questions,
};

describe("SQL Search transport", () => {
  it("preserves SQL and its execution identity through the backend proxy", async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json(result));
    vi.stubGlobal("fetch", fetch);
    const sql = "SELECT md1_prob(body, 'duplicate') FROM tickets";
    expect(await executeSQL(sql, id, new AbortController().signal, questions)).toEqual(result);
    expect(fetch).toHaveBeenCalledWith("/api/backend/sql-search/query", expect.objectContaining({
      method: "POST", body: JSON.stringify({ sql, execution_id: id, questions }),
    }));
  });

  it("rejects mismatched IDs and malformed result shapes", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    fetch.mockResolvedValue(Response.json({ ...result, execution_id: "22222222-2222-4222-8222-222222222222" }));
    await expect(executeSQL("SELECT 1", id, new AbortController().signal, questions)).rejects.toThrow(/ID/);
    fetch.mockResolvedValue(Response.json({ ...result, rows: [[0.8, 0.9]] }));
    await expect(executeSQL("SELECT 1", id, new AbortController().signal, questions)).rejects.toThrow(/column count/);
  });

  it("requires explicit cancellation acknowledgement and exposes configuration errors", async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ cancelled: true }));
    vi.stubGlobal("fetch", fetch);
    await cancelSQL(id);
    expect(fetch).toHaveBeenCalledWith("/api/backend/sql-search/cancel", expect.objectContaining({
      body: JSON.stringify({ execution_id: id }),
    }));
    fetch.mockResolvedValue(Response.json({ detail: "Pi is not configured." }, { status: 503 }));
    await expect(executeSQL("SELECT 1", id, new AbortController().signal, questions)).rejects.toThrow("Pi is not configured.");
  });

  it("rejects questions that cannot drive the SQL Noul functions", () => {
    expect(sqlQuestionsSchema.safeParse({}).success).toBe(false);
    expect(sqlQuestionsSchema.safeParse({ other: questions.match }).success).toBe(false);
    expect(sqlQuestionsSchema.safeParse({ ...questions, other: questions.match }).success).toBe(false);
    expect(sqlQuestionsSchema.safeParse({ match: {
      type: "choice", instructions: "Choose.", criteria: { a: "A", b: "B" },
    } }).success).toBe(false);
  });

  it("renders explicit NULLs, booleans and probability values", () => {
    expect(displayCell(null)).toBe("NULL");
    expect(displayCell(false)).toBe("false");
    expect(displayCell(0.812345)).toBe("0.8123");
    expect(displayCell(150)).toBe("150");
  });
});
