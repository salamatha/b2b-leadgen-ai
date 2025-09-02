import { chromium, type BrowserContext, type Page } from "playwright";
import fs from "fs";
import path from "path";
import { startTracing, stopTracing } from "./observability.ts";

// Example: prefer env LINKEDIN_HANDLE; else default
const HANDLE = process.env.LINKEDIN_HANDLE; // e.g., deepak-kumar--techstories
const USER_DATA_DIR = HANDLE ? path.resolve(`.pw-li-${HANDLE}`) : path.resolve(".pw-li-default");
const VIEWPORT = { width: 1366, height: 900 };

function isHeadless() {
  return process.env.HEADFUL === "1" ? false : true;
}

export async function clearSessionData() {
  try {
    if (fs.existsSync(USER_DATA_DIR)) {
      console.log(`[Session] Clearing session data from ${USER_DATA_DIR}`);
      fs.rmSync(USER_DATA_DIR, { recursive: true, force: true });
      console.log(`[Session] Session data cleared successfully`);
    }
  } catch (error) {
    console.warn(`[Session] Failed to clear session data:`, error);
  }
}

export async function launchPersistent(opts?: { headless?: boolean; storageState?: any }) {
  if (!fs.existsSync(USER_DATA_DIR)) fs.mkdirSync(USER_DATA_DIR, { recursive: true });
  
  const contextOptions: any = {
    headless: opts?.headless !== undefined ? opts.headless : isHeadless(),
    viewport: VIEWPORT,
    locale: "en-US"
  };

  // If storage state is provided, use it instead of persistent context
  if (opts?.storageState) {
    const ctx = await chromium.launch().then(browser => browser.newContext({
      ...contextOptions,
      storageState: opts.storageState
    }));
    const page = await ctx.newPage();
    return { ctx, page };
  } else {
    // Use persistent context for new sessions
    const ctx = await chromium.launchPersistentContext(USER_DATA_DIR, contextOptions);
    const page = await ctx.newPage();
    return { ctx, page };
  }
}

export async function isLoggedIn(page: Page) {
  try {
    // Only navigate if we're not already on LinkedIn
    const currentUrl = page.url();
    if (!currentUrl.includes('linkedin.com')) {
      await page.goto("https://www.linkedin.com/feed/", { waitUntil: "domcontentloaded", timeout: 45_000 });
    }
    
    // Wait a bit for page to settle
    await page.waitForLoadState("domcontentloaded", { timeout: 10000 }).catch(() => {});
    
    // Check current URL for login/checkpoint redirects
    const finalUrl = page.url();
    console.log(`[Login Check] Current URL: ${finalUrl}`);
    
    if (finalUrl.includes('/login') || 
        finalUrl.includes('/checkpoint') || 
        finalUrl.includes('/challenge') ||
        finalUrl.includes('/uas/login') ||
        finalUrl.includes('/security-challenge')) {
      console.log(`[Login Check] Detected login/checkpoint redirect: ${finalUrl}`);
      return false;
    }
    
    // Check for login indicators
    const loginSelectors = [
      'input[name="session_key"]',
      'input[name="session_password"]',
      '[data-test-id="sign-in-form"]',
      '.login__form',
      '.login-form',
      '#username',
      '#password',
      '[data-test-id="sign-in-form"]',
      '.sign-in-form',
      '.authwall',
      '.challenge-page'
    ];
    
    for (const selector of loginSelectors) {
      const element = await page.$(selector);
      if (element) {
        console.log(`[Login Check] Found login form element: ${selector}`);
        return false; // Found login form, not logged in
      }
    }
    
    // Check for checkpoint/challenge indicators
    const checkpointSelectors = [
      '.challenge-page',
      '.security-challenge',
      '[data-test-id="challenge"]',
      '.checkpoint-page',
      '.verification-page'
    ];
    
    for (const selector of checkpointSelectors) {
      const element = await page.$(selector);
      if (element) {
        console.log(`[Login Check] Found checkpoint element: ${selector}`);
        return false; // Found checkpoint, not logged in
      }
    }
    
    // Check for logged-in indicators
    const loggedInSelectors = [
      '[data-test-global-nav-link="profile-nav-item"]',
      '[data-test-global-nav-link="mynetwork-nav-item"]',
      '[data-test-global-nav]',
      '.global-nav',
      '.global-navigation',
      '[data-test-global-nav-link="home-nav-item"]',
      '.feed-container',
      '.scaffold-layout__content'
    ];
    
    for (const selector of loggedInSelectors) {
      const element = await page.$(selector);
      if (element) {
        console.log(`[Login Check] Found logged-in indicator: ${selector}`);
        return true; // Found navigation, logged in
      }
    }
    
    // Additional check: look for page content that indicates we're logged in
    const pageContent = await page.content();
    const hasLoggedInContent = pageContent.includes('global-nav') || 
                              pageContent.includes('feed-container') ||
                              pageContent.includes('scaffold-layout') ||
                              pageContent.includes('profile-nav-item');
    
    if (hasLoggedInContent) {
      console.log(`[Login Check] Found logged-in content indicators`);
      return true;
    }
    
    console.log(`[Login Check] No clear login status indicators found`);
    return false;
  } catch (error) {
    console.error(`[Login Check] Error checking login status:`, error);
    return false; 
  }
}

export async function ensureLoginInteractive(): Promise<void> {
  const { ctx, page } = await launchPersistent({ headless: false });
  try {
    console.log("[login] Opening LinkedIn for interactive login...");
    await page.goto("https://www.linkedin.com/feed/", { waitUntil: "domcontentloaded" });
    // Wait up to 10 minutes for user to complete login / 2FA
    await page.waitForSelector(
      '[data-test-global-nav-link="profile-nav-item"], [data-test-global-nav-link="mynetwork-nav-item"]',
      { timeout: 10 * 60 * 1000 }
    );
    console.log("[login] Login detected.");
  } finally {
    await ctx.close().catch(() => {});
  }
}

export async function withLinkedIn<T>(
  fn: (ctx: BrowserContext, page: Page) => Promise<T>,
  opts?: { headless?: boolean; traceLabel?: string; storageState?: any }
) {
  const { ctx, page } = await launchPersistent({ 
    headless: opts?.headless,
    storageState: opts?.storageState 
  });
  let tracing = false;
  let result: T;
  
  try {
    const loginStatus = await isLoggedIn(page);
    if (!loginStatus) {
      // Check if we were redirected to login/checkpoint
      const currentUrl = page.url();
      if (currentUrl.includes('/login') || 
          currentUrl.includes('/checkpoint') || 
          currentUrl.includes('/challenge') ||
          currentUrl.includes('/uas/login') ||
          currentUrl.includes('/security-challenge')) {
        console.log(`🔐 Session invalid: redirected to ${currentUrl}`);
        console.log(`🧹 Clearing session data and requesting fresh login...`);
        await clearSessionData();
        throw new Error(`Session invalid: redirected to login/checkpoint. Please log in again.`);
      }
      
      // If not logged in and in headful mode, wait for manual login
      if (!opts?.headless) {
        console.log("🔐 Not logged in. Please log in manually in the browser...");
        console.log("⏳ Waiting for login... (check the browser window)");
        let loggedIn = false;
        for (let i = 0; i < 60; i++) { // Wait up to 5 minutes
          await new Promise(resolve => setTimeout(resolve, 5000)); // Check every 5 seconds
          loggedIn = await isLoggedIn(page);
          if (loggedIn) {
            console.log("✅ Login detected! Proceeding with search...");
            break;
          }
          if (i % 6 === 0) { // Every 30 seconds
            console.log("⏳ Still waiting for login... (check the browser window)");
          }
        }
        if (!loggedIn) {
          throw new Error("Login timeout. Please log in manually and try again.");
        }
      } else {
        throw new Error("LinkedIn not logged in. Run once with HEADFUL=1 to login, then rerun.");
      }
    }
    
    if (opts?.traceLabel) {
      await startTracing(ctx, opts.traceLabel);
      tracing = true;
    }
    
    // Execute the main function
    result = await fn(ctx, page);
    
    // Wait for any pending operations to complete
    await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
    
    return result;
  } catch (error) {
    console.error("Error in withLinkedIn:", error);
    throw error;
  } finally {
    // Ensure tracing stops BEFORE closing the context
    try {
      if (tracing) {
        await stopTracing(ctx, opts?.traceLabel || "unknown");
      }
    } catch (tracingError) {
      console.warn("Error stopping tracing:", tracingError);
    }
    
    // Close page and context with proper error handling
    try {
      if (page && !page.isClosed()) {
        await page.close();
      }
    } catch (pageError) {
      console.warn("Error closing page:", pageError);
    }
    
    try {
      if (ctx && !ctx.browser()?.isConnected() === false) {
        await ctx.close();
      }
    } catch (ctxError) {
      console.warn("Error closing context:", ctxError);
    }
  }
}
