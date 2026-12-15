import {defineConfig} from "@playwright/test";
import {fileURLToPath} from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const baseURL = "http://127.0.0.1:1437";

export default defineConfig({
  testDir: ".",
  outputDir: root + ".local/marketing/checks",
  workers: 2,
  fullyParallel: true,
  use: {
    baseURL, channel: "chrome", colorScheme: "light",
    viewport: {width: 390, height: 844}, deviceScaleFactor: 2,
    isMobile: true, hasTouch: true, screenshot: "only-on-failure",
  },
  webServer: {
    cwd: root, command: "node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 1437",
    url: baseURL,
  },
});
