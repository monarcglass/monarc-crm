import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: {
    include: ["tests/unit/**/*.test.ts"],
    env: {
      FILE_STORAGE_DIR: path.resolve(import.meta.dirname, "storage-test"),
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgresql://monarc:monarc@localhost:5432/monarc_test",
    },
    fileParallelism: false,
  },
});
