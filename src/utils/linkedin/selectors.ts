import type { Page, Locator } from "playwright";

// Primary selectors for LinkedIn people/jobs result cards
export function primaryCardLocator(page: Page): Locator {
  return page.locator(
    [
      '[data-chameleon-result-urn]',             // primary people result cards with URN
      'li.HjtPbIESETTemAYNBkfqOYoFbWtzQylRfmls', // actual list item class from HTML
      '.xcrvRUtosfNYcReGWohIgZalaTDOtPlqrkYJhwY', // result container class
      'div[data-view-name="search-entity-result-universal-template"]', // view name attribute
      '.search-results-container li',             // list items in search results container
      'main .search-results-container > div',     // direct children of search results container
    ].join(', ')
  );
}

// Fallback selectors for older or less common LinkedIn UI variants
export function fallbackCardLocator(page: Page): Locator {
  return page.locator(
    [
      '[data-entity-result]',                    // legacy entity result
      'li.reusable-search__result-container',    // reusable search result container
      '.entity-result__content',                 // entity result content
      '.search-result__wrapper',                 // search result wrapper
      '.search-result__info',                    // legacy search result info
      '.job-card-container',                     // jobs
      '.search-results__result',                 // newer search results
      '.entity-result',                          // entity results
      '.search-result',                          // generic search result
      '.result-card',                            // generic result card
      '[data-test-search-result]',               // test search results
      '.artdeco-list__item',                     // artdeco list items
      '.search-results__result-list li',         // list items in search results
      '.entity-result__item',                    // entity result items
      'main[role="main"] a[href*="/in/"]'        // broad link search as last resort
    ].join(', ')
  );
}
