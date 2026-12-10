import { describe, expect, it } from "vitest";
import { computerUseEstimateRates, estimateUsageCostUsd, formatEstimatedCost, sumEstimatedCosts } from "./cost";

describe("computer-use cost estimates", () => {
  it("accepts both TypeSafe and AI SDK usage field names", () => {
    expect(estimateUsageCostUsd(
      { input_tokens: 1_000_000, output_tokens: 50 },
      { inputUsdPerMillion: 0.05, outputUsdPerMillion: 0 },
    )).toBe(0.05);
    expect(estimateUsageCostUsd(
      { inputTokens: 1_000_000, outputTokens: 100_000 },
      computerUseEstimateRates.sol,
    )).toBe(6);
  });

  it("uses deployment-specific rates and cached-input discounts", () => {
    expect(computerUseEstimateRates).toMatchObject({
      pi: { inputUsdPerMillion: 0.042, outputUsdPerMillion: 0 },
      jev: { inputUsdPerMillion: 0.042, outputUsdPerMillion: 0 },
      sol: { inputUsdPerMillion: 4, cachedInputUsdPerMillion: 0.4, outputUsdPerMillion: 20 },
      terra: { inputUsdPerMillion: 2, cachedInputUsdPerMillion: 0.2, outputUsdPerMillion: 12 },
      luna: { inputUsdPerMillion: 0.2, cachedInputUsdPerMillion: 0.02, outputUsdPerMillion: 1.2 },
    });
    expect(estimateUsageCostUsd(
      { input_tokens: 1_000_000, output_tokens: 1_000_000 },
      computerUseEstimateRates.jev,
    )).toBe(0.042);
    expect(computerUseEstimateRates.jev).toEqual(computerUseEstimateRates.pi);
    expect(estimateUsageCostUsd(
      {
        inputTokens: 1_000_000,
        outputTokens: 100_000,
        inputTokenDetails: { cacheReadTokens: 250_000 },
      },
      computerUseEstimateRates.sol,
    )).toBe(5.1);
  });

  it("does not manufacture a complete estimate from missing usage", () => {
    expect(estimateUsageCostUsd(
      { inputTokens: 100 },
      computerUseEstimateRates.sol,
    )).toBeNull();
    expect(sumEstimatedCosts([0.001, null])).toBeNull();
  });

  it("formats small estimates without rounding them to zero", () => {
    expect(formatEstimatedCost(0)).toBe("$0.0000");
    expect(formatEstimatedCost(0.00001)).toBe("<$0.0001");
    expect(formatEstimatedCost(null)).toBe("n/a");
  });
});
