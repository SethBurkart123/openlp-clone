import { defineConfig } from "vitest/config";
import baseConfig from "./vite.config";

export default defineConfig({
  ...baseConfig,
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.vitest.ts"]
  }
});
