import { chromium, BrowserContext } from "playwright";

export async function lookupGeoId(term: string): Promise<string | null> {
  const browser = await chromium.launch();
  const context: BrowserContext = await browser.newContext({
    storageState: "li-auth.json", // saved once after manual login
  });
  const page = await context.newPage();
  try {
    await page.goto(
      `https://www.linkedin.com/jobs/search/?keywords=&location=${encodeURIComponent(term)}`
    );
    await page.waitForURL(/geoId=\d+/, { timeout: 15000 });
    const m = page.url().match(/geoId=(\d+)/);
    return m ? m[1] : null;
  } finally {
    await browser.close();
  }
}


