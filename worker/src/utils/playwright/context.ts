// worker/src/utils/playwright/context.ts
import { chromium, type BrowserContext, type Page } from "playwright";
import path from "path";

// First run note: set headless: false to log in once manually
const USER_DATA_DIR = "./.pw-li";

/**
 * Launches a persistent Playwright context using Chromium
 * @returns Object containing browser context and page
 */
export async function launchPersistent(): Promise<{ ctx: BrowserContext; page: Page }> {
  const userDataDir = path.resolve(USER_DATA_DIR);
  
  const browser = await chromium.launch({
    headless: true, // Set to false for first-time login
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-accelerated-2d-canvas",
      "--no-first-run",
      "--no-zygote",
      "--disable-gpu"
    ]
  });

  const ctx = await browser.newContext({
    userDataDir,
    viewport: { width: 1280, height: 720 },
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
  });

  const page = await ctx.newPage();
  
  return { ctx, page };
}

/**
 * Checks if user is logged into LinkedIn by looking for top navigation selectors
 * @param page Playwright page object
 * @returns Promise<boolean> indicating login status
 */
export async function isLoggedIn(page: Page): Promise<boolean> {
  try {
    // Wait for page to be ready
    await page.waitForLoadState("domcontentloaded", { timeout: 5000 });
    
    // Check for LinkedIn top navigation elements that indicate logged-in state
    const selectors = [
      '[data-test-global-nav]',
      '[data-test-top-nav]',
      '.global-nav',
      '[data-control-name="nav.messaging"]',
      '[data-control-name="nav.notifications"]',
      '[data-test-id="nav-settings__dropdown-trigger"]'
    ];
    
    for (const selector of selectors) {
      const element = await page.$(selector);
      if (element) {
        return true;
      }
    }
    
    // Also check for login page indicators (negative check)
    const loginIndicators = [
      'input[name="session_key"]',
      'input[name="session_password"]',
      '[data-test-id="login__form"]',
      '.login__form'
    ];
    
    for (const selector of loginIndicators) {
      const element = await page.$(selector);
      if (element) {
        return false;
      }
    }
    
    return false;
  } catch (error) {
    console.error("Error checking login status:", error);
    return false;
  }
}

/**
 * Opens LinkedIn feed, asserts logged-in status, runs provided function, and closes safely
 * @param fn Function to execute with the page
 * @returns Promise<T> result of the function
 */
export async function withLinkedIn<T>(fn: (page: Page) => Promise<T>): Promise<T> {
  const { ctx, page } = await launchPersistent();
  
  try {
    // Navigate to LinkedIn feed
    await page.goto("https://www.linkedin.com/feed/", {
      waitUntil: "domcontentloaded",
      timeout: 30000
    });
    
    // Check if logged in
    const loggedIn = await isLoggedIn(page);
    if (!loggedIn) {
      throw new Error("Not logged into LinkedIn. Please log in manually first by setting headless: false");
    }
    
    // Execute the provided function
    const result = await fn(page);
    return result;
    
  } finally {
    // Clean up
    await page.close();
    await ctx.close();
  }
}
