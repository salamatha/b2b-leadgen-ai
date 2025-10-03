import { chromium } from "playwright";

(async () => {
  const browser = await chromium.launch({ headless: false });
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto("https://www.linkedin.com/login");
  console.log("➡️  Log in manually; after your feed loads, press Enter here.");
  process.stdin.once("data", async () => {
    await ctx.storageState({ path: "li-auth.json" });
    console.log("✅ Saved session to li-auth.json");
    await browser.close();
    process.exit(0);
  });
})();


