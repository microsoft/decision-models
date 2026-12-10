export type TokenRates = {
  inputUsdPerMillion: number;
  outputUsdPerMillion: number;
  cachedInputUsdPerMillion?: number;
};

export const computerUseEstimateRates = {
  pi: { inputUsdPerMillion: 0.042, outputUsdPerMillion: 0 },
  jev: { inputUsdPerMillion: 0.042, outputUsdPerMillion: 0 },
  sol: { inputUsdPerMillion: 4, cachedInputUsdPerMillion: 0.4, outputUsdPerMillion: 20 },
  terra: { inputUsdPerMillion: 2, cachedInputUsdPerMillion: 0.2, outputUsdPerMillion: 12 },
  luna: { inputUsdPerMillion: 0.2, cachedInputUsdPerMillion: 0.02, outputUsdPerMillion: 1.2 },
} satisfies Record<string, TokenRates>;

function tokenCount(usage: Record<string, unknown> | undefined, camel: string, snake: string) {
  const value = usage?.[camel] ?? usage?.[snake];
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

export function estimateUsageCostUsd(
  usage: Record<string, unknown> | undefined,
  rates: TokenRates,
) {
  const inputTokens = tokenCount(usage, "inputTokens", "input_tokens");
  const outputTokens = tokenCount(usage, "outputTokens", "output_tokens");
  if (inputTokens === null || (rates.outputUsdPerMillion > 0 && outputTokens === null)) return null;
  const inputDetails = usage?.inputTokenDetails;
  const cachedInputTokens = inputDetails && typeof inputDetails === "object"
    ? tokenCount(inputDetails as Record<string, unknown>, "cacheReadTokens", "cache_read_tokens")
    : null;
  const billableCachedInputTokens = rates.cachedInputUsdPerMillion === undefined
    ? 0
    : Math.min(cachedInputTokens ?? 0, inputTokens);
  const uncachedInputTokens = inputTokens - billableCachedInputTokens;
  return (
    uncachedInputTokens * rates.inputUsdPerMillion
    + billableCachedInputTokens * (rates.cachedInputUsdPerMillion ?? rates.inputUsdPerMillion)
    + (outputTokens ?? 0) * rates.outputUsdPerMillion
  ) / 1_000_000;
}

export function sumEstimatedCosts(costs: Array<number | null>) {
  return costs.some(cost => cost === null)
    ? null
    : costs.reduce<number>((sum, cost) => sum + (cost ?? 0), 0);
}

export function formatEstimatedCost(cost: number | null) {
  if (cost === null) return "n/a";
  if (cost > 0 && cost < 0.0001) return "<$0.0001";
  return `$${cost.toFixed(4)}`;
}
