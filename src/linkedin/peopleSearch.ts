// src/linkedin/peopleSearch.ts
import { withLinkedIn } from "../utils/playwright/context.js";
import { wireRateLimitListener, actionPause, randInt } from "../utils/playwright/pacing.js";
import { safeGoto, saveHtmlDump } from "../utils/playwright/navigation.js";
import { primaryCardLocator, fallbackCardLocator } from "../utils/linkedin/selectors.js";

export type PersonCard = { name: string; title: string; link: string | null };

export async function searchPeople(query: string): Promise<PersonCard[]> {
  return withLinkedIn(async (_ctx, page) => {
    wireRateLimitListener(page);
    const url = `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(query)}`;
    await safeGoto(page, url, "people-search");

      // Scroll to load more results gradually
      for (let i = 0; i < 5; i++) {
        await page.mouse.wheel(0, randInt(900, 1400));
        await actionPause();
      }

      // After scrolling, wait briefly for cards to render
      try {
        await page.waitForSelector('[data-entity-result], .entity-result, .reusable-search__result-container, .search-result__wrapper, main[role="main"] .search-results-container', { timeout: 8000 });
      } catch {}

      let cards = primaryCardLocator(page);
      let n = await cards.count();
      if (n === 0) {
        cards = fallbackCardLocator(page);
        n = await cards.count();
      }
      
      if (n === 0) {
        console.warn("⚠ No result cards detected — dumping HTML for debug");
        await saveHtmlDump(page, "people-search-dump.html");
        return [];
      }
      console.log(`[Debug] Found ${n} result cards`);
      
      const out: PersonCard[] = [];

      for (let i = 0; i < Math.min(n, 25); i++) {
        try {
          console.log(`[Debug] Extracting card ${i + 1}/${Math.min(n, 25)}`);
          
          const c = cards.nth(i);
          
          // Extract name with timeout
          const name = await Promise.race([
            c.locator([
              'span[dir="ltr"]',
              'span.entity-result__title-text',
              'a.app-aware-link span[aria-hidden="true"]',
              'a span[dir="ltr"]'
            ].join(', ')).first().textContent(),
            new Promise<string | null>((_, reject) => 
              setTimeout(() => reject(new Error('timeout')), 5000)
            )
          ]).catch(() => null) || "";

          // Extract title with timeout
          const title = await Promise.race([
            c.locator([
              '.entity-result__primary-subtitle',
              '.entity-result__summary',
              '.job-card-container__primary-description',
              '.search-result__snippets',
              'p'
            ].join(', ')).first().textContent(),
            new Promise<string | null>((_, reject) => 
              setTimeout(() => reject(new Error('timeout')), 5000)
            )
          ]).catch(() => null) || "";

          // Extract link with timeout
          const link = await Promise.race([
            c.locator([
              'a.app-aware-link[href*="/in/"]',
              'a.app-aware-link[href*="/company/"]',
              'a[href*="/in/"]',
              'a[href*="/company/"]'
            ].join(', ')).first().getAttribute('href'),
            new Promise<string | null>((_, reject) => 
              setTimeout(() => reject(new Error('timeout')), 5000)
            )
          ]).catch(() => null);

          const trimmedName = name.trim();
          const trimmedTitle = title.trim();
          
          if (trimmedName || trimmedTitle || link) {
            out.push({ name: trimmedName, title: trimmedTitle, link });
            console.log(`[Debug] Extracted: ${trimmedName || 'N/A'} - ${trimmedTitle || 'N/A'}`);
          } else {
            console.log(`[Debug] Card ${i + 1} had no extractable data`);
          }
          
        } catch (error) {
          console.warn(`[Debug] Error extracting card ${i + 1}:`, error);
          // Continue with next card instead of failing completely
        }
      }

      // Fallback: if still empty, do a broad DOM scrape for profile anchors under main
      if (out.length === 0) {
        try {
          const fallback = await page.evaluate(() => {
            const scope = document.querySelector('main[role="main"]') || document.body;
            const anchors = Array.from(scope.querySelectorAll('a[href*="/in/"]')) as HTMLAnchorElement[];
            const rows: { name: string; title: string; link: string | null }[] = [];
            const seen = new Set<string>();
            for (const a of anchors) {
              const href = a.getAttribute('href');
              if (!href || seen.has(href)) continue;
              seen.add(href);
              // Try to find a reasonable name and title around the anchor
              const container = a.closest('[data-entity-result], .entity-result, .reusable-search__result-container, .search-result__wrapper, li, article') || a;
              const nameNode = container.querySelector('span[dir="ltr"], span.entity-result__title-text, a span[aria-hidden="true"]') || a;
              const titleNode = container.querySelector('.entity-result__primary-subtitle, .entity-result__summary, .search-result__snippets, p');
              const name = (nameNode?.textContent || '').trim();
              const title = (titleNode?.textContent || '').trim();
              rows.push({ name, title, link: href });
              if (rows.length >= 25) break;
            }
            return rows;
          });
          if (fallback && fallback.length) {
            console.log(`[Debug] Fallback extracted ${fallback.length} results`);
            out.push(...fallback);
          }
        } catch {}
      }

      return out;
  }, { traceLabel: "people-search" });
}
