import { z } from "zod";
import { request } from "@/lib/backend";
import { scalarQuestionsSchema, type SpecFieldInput, type SystemOneQuestions } from "@/lib/system-one-spec";

const cell = z.union([z.string(), z.number().finite(), z.boolean(), z.null()]);
export const sqlQuestionsSchema = scalarQuestionsSchema.refine(
  questions => Object.keys(questions).length === 1 && questions.match?.type === "noul",
  "SQL Search requires one Noul question named match.",
);
export type SQLQuestions = z.infer<typeof sqlQuestionsSchema>;

export function validateSQLSpec(fields: SpecFieldInput[]): string | null {
  return fields.length === 1 && fields[0].id === "match" && fields[0].type === "noul"
    ? null : "SQL Search requires one Noul question named match.";
}

const corpusSchema = z.object({
  version: z.string(), hash: z.string(), synthetic: z.literal(true),
  tables: z.array(z.object({
    name: z.string(), columns: z.record(z.string(), z.string()),
    rows: z.array(z.record(z.string(), cell)),
  })),
  examples: z.array(z.object({ title: z.string(), sql: z.string() })).min(1),
  model: z.object({ configured: z.boolean(), provider: z.literal("pi"), name: z.string() }),
  questions: sqlQuestionsSchema,
  limits: z.object({
    result_rows: z.number(), evaluation_pairs: z.number(), timeout_seconds: z.number(),
  }),
});
const resultSchema = z.object({
  execution_id: z.string().uuid(),
  columns: z.array(z.object({ name: z.string(), type: z.string() })),
  rows: z.array(z.array(cell)),
  truncated: z.boolean(), elapsed_ms: z.number(), pi_elapsed_ms: z.number().nonnegative().optional(),
  evaluated_pairs: z.number(),
  cache_hits: z.number(), requests: z.number(),
  usage: z.array(z.object({
    input_tokens: z.number().int().nonnegative().optional(),
    output_tokens: z.number().int().nonnegative().optional(),
  })),
  provider: z.literal("pi"), model: z.string(), question_version: z.string(),
  question_hash: z.string().regex(/^[a-f0-9]{64}$/), questions: sqlQuestionsSchema,
}).refine(value => value.rows.every(row => row.length === value.columns.length), {
  message: "SQL result column count does not match its rows.",
});
export type Corpus = z.infer<typeof corpusSchema>;
export type SQLResult = z.infer<typeof resultSchema>;

export async function loadCorpus(signal: AbortSignal): Promise<Corpus> {
  return corpusSchema.parse(await request("sql-search/corpus", { signal }));
}

export async function executeSQL(
  sql: string, executionId: string, signal: AbortSignal, questions: SystemOneQuestions,
): Promise<SQLResult> {
  const result = resultSchema.parse(await request("sql-search/query", {
    method: "POST", body: JSON.stringify({ sql, execution_id: executionId, questions: sqlQuestionsSchema.parse(questions) }), signal,
  }));
  if (result.execution_id !== executionId) throw new Error("SQL execution ID does not match the request.");
  return result;
}

export async function cancelSQL(executionId: string): Promise<void> {
  z.object({ cancelled: z.literal(true) }).parse(await request("sql-search/cancel", {
    method: "POST", body: JSON.stringify({ execution_id: executionId }),
  }));
}

export function displayCell(value: z.infer<typeof cell>): string {
  return value === null ? "NULL" : typeof value === "number"
    ? Number.isInteger(value) ? String(value) : value.toFixed(4)
    : String(value);
}
