// worker/src/utils/playwright/navigation.ts
import { type Page } from "playwright";
import fs from "fs";
import path from "path";
import { actionPause } from "./pacing.js";

/**
 * Safely navigates to a URL with retry logic and waits for LinkedIn-specific content
 * @param page Playwright page object
 * @param url URL to navigate to
 * @param label Label for error reporting and screenshot naming
 * @returns Promise<void>
 */
export async function safeGoto(page: Page, url: string, label: string): Promise<void> {
  const maxRetries = 3;
  const waitSelectors = [
    '[data-entity-result]',
    '.reusable-search__result-container', 
    '[data-test-global-nav-link="profile-nav-item"]'
  ];
  
  let lastError: Error | null = null;
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      console.log(`[Navigation] Attempt ${attempt}/${maxRetries}: Navigating to ${url}`);
      
      // Navigate to URL
      await page.goto(url, {
        waitUntil: "domcontentloaded",
        timeout: 30000
      });
      
      // Wait for any of the specified selectors to appear
      console.log(`[Navigation] Waiting for content selectors...`);
      await Promise.race(
        waitSelectors.map(selector => 
          page.waitForSelector(selector, { timeout: 10000 })
        )
      );
      
      console.log(`[Navigation] Successfully loaded ${url}`);
      
      await actionPause();
      
      return; // Success - exit function
      
    } catch (error) {
      lastError = error as Error;
      console.warn(`[Navigation] Attempt ${attempt} failed:`, error);
      
      if (attempt < maxRetries) {
        // Wait before retry
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    }
  }
  
  // All retries failed - capture screenshot and throw error
  console.error(`[Navigation] All ${maxRetries} attempts failed for ${url}`);
  
  try {
    await captureFailureScreenshot(page, label);
  } catch (screenshotError) {
    console.error("[Navigation] Failed to capture screenshot:", screenshotError);
  }
  
  throw new Error(`Navigation failed after ${maxRetries} attempts: ${lastError?.message}`);
}

/**
 * Captures a full-page screenshot and saves it to artifacts directory
 * @param page Playwright page object
 * @param label Label for the screenshot filename
 */
async function captureFailureScreenshot(page: Page, label: string): Promise<void> {
  // Create artifacts directory if it doesn't exist
  const artifactsDir = path.resolve("./artifacts");
  if (!fs.existsSync(artifactsDir)) {
    fs.mkdirSync(artifactsDir, { recursive: true });
  }
  
  // Generate filename with timestamp
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const filename = `${label}_${timestamp}.png`;
  const filepath = path.join(artifactsDir, filename);
  
  // Capture full page screenshot
  await page.screenshot({
    path: filepath,
    fullPage: true
  });
  
  console.log(`[Navigation] Screenshot saved: ${filepath}`);
}
