import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import { fileURLToPath } from "node:url";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    settings: { next: { rootDir: fileURLToPath(new URL("./apps/web/", import.meta.url)) } },
    rules: {
      // Hydration and backend synchronization intentionally initialize client state in effects.
      "react-hooks/set-state-in-effect": "off"
    }
  },
  globalIgnores(["**/.next/**", "**/next-env.d.ts", "**/.venv/**", "apps/web/public/tdd/**"])
]);
