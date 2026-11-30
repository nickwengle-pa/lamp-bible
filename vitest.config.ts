import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// Unit tests only: kept separate from vite.config.ts so the Cloudflare/vinext
// plugins are not loaded.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
