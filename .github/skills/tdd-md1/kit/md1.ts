// MD1 (Microsoft-Decision-1) client for tests: typed questions over text/JSON state and up to 8 images.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export type Criteria = Record<string, string>;
export type Question =
  | { type: "noul"; instructions: string; criteria: { true: string; false: string } }
  | { type: "choice"; instructions: string; criteria: Criteria }
  | { type: "score"; instructions: string; criteria: Criteria };

export type Answer =
  | { type: "noul"; noul: number }
  | { type: "choice"; choice: string; probabilities: Record<string, number>; confidence?: number }
  | { type: "score"; score: number; probabilities: Record<string, number> };

export interface AskInput {
  state: unknown;
  questions: Record<string, Question>;
  /** PNG or JPEG bytes. At most 8; each side must be 280..1568 px. */
  images?: Buffer[];
  /** Free-form label recorded in the call log (for example a check id). */
  label?: string;
}

export interface AskResult {
  answers: Record<string, Answer>;
  model: string;
  usage: { input_tokens?: number; output_tokens?: number };
  latencyMs: number;
  cached: boolean;
}

const MAX_IMAGES = 8;
const MIN_SIDE = 280;
const MAX_SIDE = 1568;

export const md1Dir = () => process.env.MD1_WORKDIR ?? join(process.cwd(), ".md1");

export function imageSize(bytes: Buffer): { width: number; height: number; format: "png" | "jpeg" } {
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), format: "png" };
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset < bytes.length) {
      const marker = bytes[offset + 1];
      const length = bytes.readUInt16BE(offset + 2);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { height: bytes.readUInt16BE(offset + 5), width: bytes.readUInt16BE(offset + 7), format: "jpeg" };
      }
      offset += 2 + length;
    }
  }
  throw new Error("MD1 images must be PNG or JPEG.");
}

export function validateImages(images: Buffer[]) {
  if (images.length > MAX_IMAGES) throw new Error(`MD1 accepts at most ${MAX_IMAGES} images per call; got ${images.length}.`);
  return images.map((bytes, index) => {
    const { width, height, format } = imageSize(bytes);
    if (Math.min(width, height) < MIN_SIDE || Math.max(width, height) > MAX_SIDE) {
      throw new Error(
        `Image ${index} is ${width}x${height}; MD1 needs each side within ${MIN_SIDE}..${MAX_SIDE} px. ` +
          "Capture at a supported viewport or clip the screenshot.",
      );
    }
    return { format, data_base64: bytes.toString("base64") };
  });
}

export function buildBody(input: AskInput, deployment: string) {
  const images = validateImages(input.images ?? []);
  if (!images.length) return { model: deployment, state: input.state, questions: input.questions };
  const assets = Object.fromEntries(images.map((image, i) => [`image-${i + 1}`, { type: "image", ...image }]));
  return {
    model: deployment,
    state: { context: input.state, images: Object.keys(assets).map((name) => `image:${name}`) },
    questions: input.questions,
    assets,
  };
}

/** Request or contract errors that retrying cannot fix. */
export class Md1PermanentError extends Error {}

let cachedToken: { value: string; expires: number } | undefined;

function authorization(): string {
  if (process.env.MD1_API_KEY) return `Bearer ${process.env.MD1_API_KEY}`;
  if (!cachedToken || cachedToken.expires < Date.now() + 60_000) {
    const raw = execFileSync(
      process.env.AZ_PATH ?? "az",
      ["account", "get-access-token", "--resource", "https://cognitiveservices.azure.com", "-o", "json"],
      { encoding: "utf8" },
    );
    const parsed = JSON.parse(raw) as { accessToken: string; expires_on?: number; expiresOn?: string };
    const expires = parsed.expires_on ? parsed.expires_on * 1000 : Date.parse(parsed.expiresOn ?? "") || Date.now() + 600_000;
    cachedToken = { value: parsed.accessToken, expires };
  }
  return `Bearer ${cachedToken.value}`;
}

export function validateAnswers(questions: Record<string, Question>, answers: unknown): Record<string, Answer> {
  if (!answers || typeof answers !== "object") throw new Md1PermanentError("MD1 response has no answers object.");
  const record = answers as Record<string, Answer>;
  for (const [id, question] of Object.entries(questions)) {
    const answer = record[id];
    if (!answer || answer.type !== question.type) throw new Md1PermanentError(`MD1 answer for "${id}" is missing or has the wrong type.`);
    if (answer.type === "noul" && !(answer.noul >= 0 && answer.noul <= 1)) throw new Md1PermanentError(`MD1 noul for "${id}" is out of range.`);
    if (answer.type !== "noul") {
      const keys = Object.keys(answer.probabilities ?? {}).sort().join("|");
      if (keys !== Object.keys(question.criteria).sort().join("|")) throw new Md1PermanentError(`MD1 probabilities for "${id}" do not match criteria.`);
    }
  }
  return record;
}

function log(entry: object) {
  const file = join(md1Dir(), "calls.jsonl");
  mkdirSync(dirname(file), { recursive: true });
  appendFileSync(file, `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`);
}

/** Ask MD1. Identical requests are served from a content-addressed cache so unchanged screens cost nothing. */
export async function ask(input: AskInput): Promise<AskResult> {
  const endpoint = process.env.MD1_ENDPOINT;
  const deployment = process.env.MD1_DEPLOYMENT;
  if (!endpoint || !deployment) throw new Error("Set MD1_ENDPOINT (…/providers/microsoft/v1/systemone) and MD1_DEPLOYMENT.");
  const body = buildBody(input, deployment);
  const serialized = JSON.stringify(body);
  const key = createHash("sha256").update(serialized).digest("hex");
  const cacheFile = join(md1Dir(), "cache", `${key}.json`);
  const questionIds = Object.keys(input.questions);
  if (process.env.MD1_CACHE !== "off" && existsSync(cacheFile)) {
    const hit = JSON.parse(readFileSync(cacheFile, "utf8")) as Omit<AskResult, "cached" | "latencyMs">;
    log({ label: input.label, questionIds, cached: true, latencyMs: 0, model: hit.model, images: input.images?.length ?? 0 });
    return { ...hit, cached: true, latencyMs: 0 };
  }
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    const started = performance.now();
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { Authorization: authorization(), "Content-Type": "application/json" },
        body: serialized,
        signal: AbortSignal.timeout(Number(process.env.MD1_TIMEOUT_MS ?? 30_000)),
      });
      const latencyMs = Math.round(performance.now() - started);
      const text = await response.text();
      if (response.status === 429 || response.status >= 500 || response.status === 424) {
        lastError = new Error(`MD1 HTTP ${response.status}: ${text.slice(0, 300)}`);
        await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt));
        continue;
      }
      if (!response.ok) throw new Md1PermanentError(`MD1 HTTP ${response.status}: ${text.slice(0, 300)}`);
      const data = JSON.parse(text) as { model: string; answers: unknown; usage: AskResult["usage"] };
      const result = { answers: validateAnswers(input.questions, data.answers), model: data.model, usage: data.usage ?? {} };
      mkdirSync(dirname(cacheFile), { recursive: true });
      writeFileSync(cacheFile, JSON.stringify(result));
      log({ label: input.label, questionIds, cached: false, latencyMs, model: data.model, usage: data.usage, images: input.images?.length ?? 0 });
      return { ...result, cached: false, latencyMs };
    } catch (error) {
      if (error instanceof Md1PermanentError) throw error;
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt));
    }
  }
  throw lastError;
}
