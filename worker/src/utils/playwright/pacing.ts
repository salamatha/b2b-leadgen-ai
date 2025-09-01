// worker/src/utils/playwright/pacing.ts
import type { Page } from "playwright";

export function randInt(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export async function actionPause() {
  await new Promise((r) => setTimeout(r, randInt(3000, 7000)));
}

export function wireRateLimitListener(page: Page) {
  page.on("response", (res) => {
    const s = res.status();
    if (s === 429 || s === 999) {
      console.warn("[RATE-LIMIT]", s, res.url());
    }
  });
}
