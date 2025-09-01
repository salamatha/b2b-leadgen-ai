import { withLinkedIn } from "../utils/playwright/context.js";
import { wireRateLimitListener, actionPause, randInt } from "../utils/playwright/pacing.js";
import { safeGoto } from "../utils/playwright/navigation.js";
import { startTracing, stopTracing } from "../utils/playwright/observability.js";
import { cardLocator } from "../utils/linkedin/selectors.js";

export type PersonCard = { name: string; title: string; link: string | null };

export async function searchPeople(query: string): Promise<PersonCard[]> {
  return withLinkedIn(async (page) => {
    wireRateLimitListener(page);
    
    // Get context from the page
    const ctx = page.context();
    await startTracing(ctx, "people-search");
    
    try {
      const url = `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(query)}`;
      await safeGoto(page, url, "people-search");

      // Scroll to load more results gradually
      for (let i = 0; i < 5; i++) {
        await page.mouse.wheel(0, randInt(900, 1400));
        await actionPause();
      }

      const cards = cardLocator(page);
      const n = await cards.count();
      const out: PersonCard[] = [];

      for (let i = 0; i < Math.min(n, 25); i++) {
        const c = cards.nth(i);
        const name = (await c.locator('span[dir="ltr"], a.app-aware-link').first().textContent().catch(() => null) || "").trim();
        const title = (await c.locator('.entity-result__primary-subtitle, .job-card-container__primary-description').first().textContent().catch(() => null) || "").trim();
        const link = await c.locator('a.app-aware-link').first().getAttribute('href').catch(() => null);
        if (name || title || link) out.push({ name, title, link });
      }

      return out;
    } finally {
      await stopTracing(ctx, "people-search");
    }
  });
}
