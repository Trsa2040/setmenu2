import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    // Test files share the development database and assert global counts.
    fileParallelism: false,
    testTimeout: 15000,
  },
});
