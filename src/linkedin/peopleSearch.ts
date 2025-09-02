import { withLinkedIn } from "../utils/playwright/context.ts";
import { wireRateLimitListener, actionPause, randInt } from "../utils/playwright/pacing.ts";
import { safeGoto, saveHtmlDump } from "../utils/playwright/navigation.ts";
import { primaryCardLocator, fallbackCardLocator } from "../utils/linkedin/selectors.ts";

export type PersonCard = { name: string; title: string; link: string | null };

export async function searchPeople(query: string): Promise<PersonCard[]> {
  return withLinkedIn(async (_ctx, page) => {
    try {
      wireRateLimitListener(page);
      const url = `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(query)}`;
      await safeGoto(page, url, "people-search");

      // Scroll to load more
      for (let i = 0; i < 5; i++) {
        // Check if page is still valid before scrolling
        if (page.isClosed()) {
          throw new Error("Page was closed during scrolling");
        }
        await page.mouse.wheel(0, randInt(900, 1400));
        await actionPause();
      }

      // Check if page is still valid before proceeding
      if (page.isClosed()) {
        throw new Error("Page was closed before extracting results");
      }

      let cards = primaryCardLocator(page);
      let n = await cards.count();
      if (n === 0) {
        cards = fallbackCardLocator(page);
        n = await cards.count();
      }

      const out: PersonCard[] = [];

      if (n === 0) {
        // Fallback: broad scrape if structured locators fail
        console.warn("⚠ No structured result cards detected. Attempting broad scrape...");
        const broadLinks = await page.locator('main[role="main"] a[href*="/in/"]').all();
        for (let i = 0; i < Math.min(broadLinks.length, 25); i++) {
          if (page.isClosed()) {
            throw new Error("Page was closed during fallback extraction");
          }
          const linkElement = broadLinks[i];
          const link = await linkElement.getAttribute('href').catch(() => null);
          const name = (await linkElement.textContent().catch(() => null) || "").trim();
          // Attempt to find a nearby title, e.g., from a sibling or parent element
          const titleElement = await linkElement.locator('xpath=./following-sibling::* | ./parent::*/following-sibling::*').filter({ hasText: /Manager|Engineer|Specialist/i }).first().textContent().catch(() => null);
          const title = (titleElement || "").trim();
          if (name || link) out.push({ name, title, link });
        }
        if (out.length > 0) {
          console.log(`[Debug] Fallback extracted ${out.length} results.`);
          return out;
        } else {
          console.warn("⚠ No result cards detected — dumping HTML for debug");
          await saveHtmlDump(page, "people-search-dump.html");
          return [];
        }
      }
      console.log(`[Debug] Found ${n} structured result cards`);

      for (let i = 0; i < Math.min(n, 25); i++) {
        try {
          // Check if page is still valid before each extraction
          if (page.isClosed()) {
            throw new Error("Page was closed during card extraction");
          }
          
          console.log(`[Debug] Extracting card ${i + 1}/${Math.min(n, 25)}`);
          
          const c = cards.nth(i);
        
        // Extract name with timeout
        const name = await Promise.race([
          c.locator([
            'span[dir="ltr"]',
            'span[aria-hidden="true"]',
            'a[data-test-app-aware-link] span[aria-hidden="true"]',
            'a span[dir="ltr"]',
            '.t-16 span[aria-hidden="true"]',
            '.djTUKMRbJxggeMTmqnFImzYFJZaLOtcaok span[aria-hidden="true"]'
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
            '.t-14.t-normal.t-black--light',
            '.entity-result__badge-text',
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

      return out;
    } catch (error) {
      console.error("Error in searchPeople:", error);
      throw error;
    }
  }, { traceLabel: "people-search" });
}
