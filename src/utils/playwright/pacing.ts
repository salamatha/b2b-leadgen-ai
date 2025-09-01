// src/utils/playwright/pacing.ts
import type { Page } from "playwright";

/**
 * Returns a random integer between min and max (inclusive)
 * @param min Minimum value
 * @param max Maximum value
 * @returns Random integer
 */
export function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Waits for a random duration between 3-7 seconds to mimic human behavior
 * @returns Promise<void>
 */
export async function actionPause(): Promise<void> {
  const delay = randInt(3000, 7000);
  console.log(`[Pacing] Pausing for ${delay}ms to mimic human behavior`);
  await new Promise(resolve => setTimeout(resolve, delay));
}

/**
 * Attaches a response listener to detect LinkedIn rate limiting and blocking
 * @param page Playwright page object
 */
export function wireRateLimitListener(page: Page): void {
  page.on('response', async (response) => {
    const status = response.status();
    const url = response.url();
    
    if (status === 429) {
      console.warn(`[Rate Limit] 429 Too Many Requests detected: ${url}`);
    } else if (status === 999) {
      console.error(`[Blocked] 999 Blocked by LinkedIn: ${url}`);
    }
    
    // Log other potential blocking status codes
    if (status >= 500 && status < 600) {
      console.warn(`[Server Error] ${status} detected: ${url}`);
    }
  });
  
  console.log('[Pacing] Rate limit listener attached');
}
