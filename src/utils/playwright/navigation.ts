import { type Page } from "playwright";
import fs from "fs";
import path from "path";
import { actionPause } from "./pacing.ts";

export async function safeGoto(page: Page, url: string, label: string): Promise<void> {
  const maxRetries = 3;
  const waitSelectors = [
    '[data-entity-result]',
    '.reusable-search__result-container',
    '[data-test-global-nav-link="profile-nav-item"]',
    '.search-results__result-list',
    '.search-results__result',
    '.entity-result',
    '.search-result',
    '.result-card',
    '[data-test-search-result]',
    '.artdeco-list__item',
    '.search-result__wrapper',
    '.entity-result__content',
    'main[role="main"] .search-results-container'
  ];

  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      console.log(`[Navigation] Attempt ${attempt}/${maxRetries}: Navigating to ${url}`);

      await page.goto(url, {
        waitUntil: "domcontentloaded",
        timeout: 30000
      });

      console.log(`[Navigation] Page title: ${await page.title()}`);
      console.log(`[Navigation] Current URL: ${page.url()}`);

      console.log(`[Navigation] Waiting for content selectors...`);

      try {
        await Promise.race(
          waitSelectors.map(selector =>
            page.waitForSelector(selector, { timeout: 15000 })
          )
        );
      } catch (selectorError) {
        console.log(`[Navigation] Selector wait failed after 15s timeout`);
        console.log(`[Navigation] Page title: ${await page.title()}`);
        console.log(`[Navigation] Current URL: ${page.url()}`);

        if (page.url().includes('/login') || 
            page.url().includes('/checkpoint') || 
            page.url().includes('/challenge') ||
            page.url().includes('/uas/login') ||
            page.url().includes('/security-challenge')) {
          throw new Error(`Session invalid: redirected to ${page.url()}`);
        }

        console.log(`[Navigation] Checking for any LinkedIn elements...`);

        const allSelectors = [
          '[data-test-global-nav]',
          '.search-results',
          '.entity-result',
          '.search-result',
          '.result-card',
          '.artdeco-list',
          '.search-results__result-list',
          '.entity-result__item',
          '.search-result__wrapper',
          '.entity-result__content',
          'main[role="main"]',
          '.search-results-container',
          '.reusable-search__result-container',
          '[data-entity-result]'
        ];

        const foundElements = [];
        for (const selector of allSelectors) {
          const element = await page.$(selector);
          if (element) {
            foundElements.push(selector);
          }
        }

        console.log(`[Navigation] Found elements: ${foundElements.join(', ')}`);

        if (foundElements.length > 0) {
          console.log(`[Navigation] Found LinkedIn elements, proceeding...`);
          await actionPause();
          return;
        }

        const pageContent = await page.content();
        const hasLinkedInContent = pageContent.includes('linkedin') ||
                                  pageContent.includes('LinkedIn') ||
                                  pageContent.includes('search-results') ||
                                  pageContent.includes('entity-result');

        console.log(`[Navigation] Has LinkedIn content: ${hasLinkedInContent}`);

        if (hasLinkedInContent) {
          console.log(`[Navigation] Page contains LinkedIn content, proceeding...`);
          await actionPause();
          return;
        }

        console.log(`[Navigation] No specific elements found, but proceeding anyway...`);
        await page.waitForLoadState("networkidle", { timeout: 10000 }).catch(() => {});
        await actionPause();
        return;
      }

      console.log(`[Navigation] Successfully loaded ${url}`);
      await actionPause();
      return;

    } catch (error) {
      lastError = (error as Error) ?? new Error('Unknown navigation error');
      console.warn(`[Navigation] Attempt ${attempt} failed:`, error);

      if (attempt < maxRetries) {
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    }
  }

  console.error(`[Navigation] All ${maxRetries} attempts failed for ${url}`);

  try {
    await captureFailureScreenshot(page, label);
  } catch (screenshotError) {
    console.error("[Navigation] Failed to capture screenshot:", screenshotError);
  }

  throw new Error(`Navigation failed after ${maxRetries} attempts: ${lastError?.message}`);
}

async function captureFailureScreenshot(page: Page, label: string): Promise<void> {
  const artifactsDir = path.resolve("./artifacts");
  if (!fs.existsSync(artifactsDir)) {
    fs.mkdirSync(artifactsDir, { recursive: true });
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const filename = `${label}_${timestamp}.png`;
  const filepath = path.join(artifactsDir, filename);

  await page.screenshot({
    path: filepath,
    fullPage: true
  });

  console.log(`[Navigation] Screenshot saved: ${filepath}`);
}

export async function saveHtmlDump(page: Page, filename: string): Promise<string> {
  const artifactsDir = path.resolve("./artifacts");
  if (!fs.existsSync(artifactsDir)) {
    fs.mkdirSync(artifactsDir, { recursive: true });
  }
  const file = path.join(artifactsDir, filename);
  const html = await page.content();
  await fs.promises.writeFile(file, html, "utf8");
  console.log(`[Navigation] HTML dump saved: ${file}`);
  return file;
}
