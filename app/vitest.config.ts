import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: {
        configPath: process.env.EDGEFLAGS_WRANGLER_CONFIG ?? "./wrangler.toml",
        environment: process.env.EDGEFLAGS_WRANGLER_ENV,
      },
    }),
  ],
  test: {
    exclude: ["test/architecture/**"],
    include: ["test/**/*.spec.ts"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/**/*.d.ts"],
      reporter: ["text", "html"],
      thresholds: {
        lines: 99,
      },
    },
  },
});
