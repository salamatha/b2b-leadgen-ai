// src/utils/linkedin/selectors.ts
import type { Page, Locator } from "playwright";

// Fallbacks to handle LinkedIn UI variants for people/jobs results
export function primaryCardLocator(page: Page): Locator {
  return page.locator(
    [
      '[data-entity-result]',                    // primary people result cards
      '.reusable-search__result-container',      // alt container (div)
      'li.reusable-search__result-container',    // alt container (li)
      '.search-result__info',                    // legacy
      '.job-card-container',                     // jobs
      '.search-results__result',                // newer search results
      '.entity-result',                          // entity results
      '.entity-result__content',                 // entity result content
      '.search-result',                          // search results
      '.search-result__wrapper',                 // wrapper
      'li.search-reusables__primary-results-list__item', // newer primary results list items
      'ul.reusable-search__entity-result-list > li',     // entity results list items
      '.search-results-container ul > li',               // generic list items in container
      '.result-card',                            // result cards
      '[data-test-search-result]',               // test search results
      '.artdeco-list__item',                     // artdeco list items
      '.search-results__result-list li',         // list items in search results
      '.entity-result__item',                    // entity result items
      'main[role="main"] .search-results-container .search-result', // main search results
      'main[role="main"] .search-results-container li'              // main list items
    ].join(', ')
  );
}

// A narrower fallback that focuses on known stable selectors
export function fallbackCardLocator(page: Page): Locator {
  return page.locator(
    [
      '[data-entity-result]',
      '.entity-result',
      '.entity-result__content',
      'li.search-reusables__primary-results-list__item',
      'ul.reusable-search__entity-result-list > li',
      'main[role="main"] .search-results-container li'
    ].join(', ')
  );
}
