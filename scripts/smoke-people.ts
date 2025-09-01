// scripts/smoke-people.ts
import { searchPeople } from "../src/linkedin/peopleSearch.js";

(async () => {
  try {
    console.log("🔍 Searching for 'IT Manager Saudi Arabia'...");
    console.log("📝 Note: Browser will open for LinkedIn login if not already logged in");
    console.log("⏳ Please log in manually when the browser opens...");
    
    const rows = await searchPeople("IT Manager Saudi Arabia");
    
    console.log(`\n📊 Found ${rows.length} results. Showing first 5:`);
    console.log("=" .repeat(60));
    
    rows.slice(0, 5).forEach((person, index) => {
      console.log(`${index + 1}. ${person.name || 'N/A'}`);
      console.log(`   Title: ${person.title || 'N/A'}`);
      console.log(`   Link: ${person.link || 'N/A'}`);
      console.log("");
    });
    
    console.log("✅ Smoke test completed successfully!");
    console.log("💡 After successful login, you can set headless: true in src/utils/playwright/context.ts");
  } catch (e: any) {
    console.error("❌ Smoke test failed:", e?.message || e);
    console.log("\n💡 To fix this:");
    console.log("1. Make sure you're logged into LinkedIn in the browser");
    console.log("2. After successful login, set headless: true in src/utils/playwright/context.ts");
    process.exit(1);
  }
})();
