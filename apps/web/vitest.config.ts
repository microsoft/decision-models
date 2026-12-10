import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "@playgrounds": fileURLToPath(new URL("../../playgrounds", import.meta.url)),
    },
  },
  test: {
    include: ["src/**/*.test.{ts,tsx}", "../../playgrounds/**/*.test.{ts,tsx}"],
    environment: "jsdom",
    // Let jsdom provide storage instead of Node's native Web Storage globals.
    execArgv: ["--no-experimental-webstorage"],
    setupFiles: ["./src/test/setup.ts"],
  }
});
