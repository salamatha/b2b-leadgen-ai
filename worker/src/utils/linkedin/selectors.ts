import type { Page, Locator } from "playwright";

// Fallbacks to handle LinkedIn UI variants for people/jobs results
export function cardLocator(page: Page): Locator {
  return page.locator(
    [
      '[data-entity-result]',                    // primary people result cards
      '.reusable-search__result-container',      // alt container
      '.search-result__info',                    // legacy
      '.job-card-container',                     // jobs
    ].join(', ')
  );
}
