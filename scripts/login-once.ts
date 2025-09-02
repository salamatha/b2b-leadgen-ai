import { chromium } from "playwright";
import fs from "fs";
import path from "path";

const USER_DATA_DIR = path.resolve(".pw-li");
if (!fs.existsSync(USER_DATA_DIR)) fs.mkdirSync(USER_DATA_DIR, { recursive: true });

(async () => {
  const ctx = await chromium.launchPersistentContext(USER_DATA_DIR, {
    headless: false,  // run headed so user can log in
    viewport: { width: 1366, height: 900 },
    locale: "en-US"
  });
  const page = await ctx.newPage();

  console.log("▶ A browser window opened. Please log in to LinkedIn manually.");
  await page.goto("https://www.linkedin.com/feed/", { waitUntil: "domcontentloaded" });

  await page.waitForSelector(
    '[data-test-global-nav-link="profile-nav-item"], [data-test-global-nav-link="mynetwork-nav-item"]',
    { timeout: 0 }
  );

  console.log("✅ Login detected! You can close the browser now.");
  await page.close();
  await ctx.close();
})();
