export const primaryModelName = "Microsoft-Decision-1";
export const primaryModelDocsUrl = "https://learn.microsoft.com/en-us/azure/foundry/foundry-models/how-to/use-foundry-models-microsoft-decision";
export function providerDisplayName(provider: "pi") {
  return provider === "pi" ? primaryModelName : provider;
}
