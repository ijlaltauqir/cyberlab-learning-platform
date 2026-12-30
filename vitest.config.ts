import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const alias = {
  "@/": fileURLToPath(new URL("./src/", import.meta.url)),
  "@content/": fileURLToPath(new URL("./content/", import.meta.url)),
  "server-only": fileURLToPath(new URL("./tests/empty.ts", import.meta.url)),
};

export default defineConfig({
  resolve: { alias },
  test: {
    projects: [
      { resolve: { alias }, test: { name: "unit", include: ["tests/unit/**/*.test.ts"] } },
      {
        resolve: { alias },
        test: {
          name: "integration", include: ["tests/integration/**/*.test.ts"], globalSetup: "tests/integration/global-setup.ts",
          setupFiles: ["tests/integration/env.ts"], fileParallelism: false, testTimeout: 30_000, hookTimeout: 60_000,
        },
      },
    ],
  },
});
