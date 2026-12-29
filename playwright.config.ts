import { defineConfig } from "@playwright/test";
export default defineConfig({
  testMatch: "**/*.spec.ts",
  timeout: 45000,
  use: {
    actionTimeout: 5000,
    baseURL: "http://127.0.0.1:4173",
    viewport: { width: 375, height: 812 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: "reduce",
  },
  projects: [
    { name: "webkit", use: { browserName: "webkit" } },
    { name: "chrome", use: { browserName: "chromium", channel: "chrome" } },
  ],
  webServer: {
    command: "npm run preview -- --host 127.0.0.1 --strictPort",
    port: 4173,
  },
});
