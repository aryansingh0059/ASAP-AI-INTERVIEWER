import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    fileParallelism: false,
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov", "json-summary"],
      reportsDirectory: "../../reports/coverage/frontend",
      include: ["src/**/*.{js,jsx}"],
      exclude: [
        "src/**/__tests__/**",
        "src/main.jsx",
        "src/pages/DesignPreview/**",
      ],
    },
  },
});
