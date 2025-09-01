// src/utils/playwright/context.ts
import { chromium, type BrowserContext, type Page } from "playwright";
import fs from "fs";
import path from "path";
import { startTracing, stopTracing } from "./observability";

const USER_DATA_DIR = path.resolve(".pw-li");
const VIEWPORT = { width: 1366, height: 900 };

function isHeadless() {
  return process.env.HEADFUL === "1" ? false : true;
}

/**
 * Launches a persistent Playwright context using Chromium
 * @returns Object containing browser context and page
 */
export async function launchPersistent(opts?: { headless?: boolean }) {
  if (!fs.existsSync(USER_DATA_DIR)) fs.mkdirSync(USER_DATA_DIR, { recursive: true });
  const ctx = await chromium.launchPersistentContext(USER_DATA_DIR, {
    headless: opts?.headless ?? isHeadless(),
    viewport: VIEWPORT,
    locale: "en-US"
  });
  const page = await ctx.newPage();
  return { ctx, page };
}

/**
 * Checks if user is logged into LinkedIn by looking for top navigation selectors
 * @param page Playwright page object
 * @returns Promise<boolean> indicating login status
 */
export async function isLoggedIn(page: Page) {
  try {
    // Only navigate if we're not already on LinkedIn
    const currentUrl = page.url();
    if (!currentUrl.includes('linkedin.com')) {
      await page.goto("https://www.linkedin.com/feed/", { waitUntil: "domcontentloaded", timeout: 45_000 });
    }
    
    // Wait a bit for page to settle
    await page.waitForLoadState("domcontentloaded", { timeout: 10000 }).catch(() => {});
    
    // Check for login indicators
    const loginSelectors = [
      'input[name="session_key"]',
      'input[name="session_password"]',
      '[data-test-id="sign-in-form"]',
      '.login__form'
    ];
    
    for (const selector of loginSelectors) {
      const element = await page.$(selector);
      if (element) {
        return false; // Found login form, not logged in
      }
    }
    
    // Check for logged-in indicators
    const loggedInSelectors = [
      '[data-test-global-nav-link="profile-nav-item"]',
      '[data-test-global-nav-link="mynetwork-nav-item"]',
      '[data-test-global-nav]',
      '.global-nav'
    ];
    
    for (const selector of loggedInSelectors) {
      const element = await page.$(selector);
      if (element) {
        return true; // Found navigation, logged in
      }
    }
    
    return false;
  } catch { 
    return false; 
  }
}

/**
 * Opens LinkedIn feed, asserts logged-in status, runs provided function, and closes safely
 * @param fn Function to execute with the page
 * @returns Promise<T> result of the function
 */
export async function withLinkedIn<T>(
  fn: (ctx: BrowserContext, page: Page) => Promise<T>,
  opts?: { headless?: boolean; traceLabel?: string }
) {
  const { ctx, page } = await launchPersistent({ headless: opts?.headless });
  let tracing = false;
  try {
    const effectiveHeadless = opts?.headless ?? isHeadless();
    let loggedIn = await isLoggedIn(page);
    if (!loggedIn) {
      if (effectiveHeadless) {
        throw new Error("LinkedIn not logged in. Run once with HEADFUL=1 to login, then rerun.");
      }
      console.log("🔐 Not logged in. Please log in manually in the opened browser window...");
      console.log("⏳ Waiting for login (up to 5 minutes)...");
      for (let i = 0; i < 60; i++) { // 60 * 5s = 5 minutes
        await new Promise((r) => setTimeout(r, 5000));
        loggedIn = await isLoggedIn(page);
        if (loggedIn) {
          console.log("✅ Login detected. Continuing...");
          break;
        }
        if (i % 6 === 0) console.log("⏳ Still waiting for login...");
      }
      if (!loggedIn) {
        throw new Error("Login timeout. Please complete LinkedIn login and retry.");
      }
    }
    if (opts?.traceLabel) {
      await startTracing(ctx, opts.traceLabel);
      tracing = true;
    }
    const result = await fn(ctx, page);
    if (tracing) await stopTracing(ctx, opts!.traceLabel!);
    return result;
  } finally {
    // Ensure tracing stops BEFORE closing the context
    try {
      if (tracing) await stopTracing(ctx, opts!.traceLabel!);
    } catch {}
    await page.close().catch(() => {});
    await ctx.close().catch(() => {});
  }
}
