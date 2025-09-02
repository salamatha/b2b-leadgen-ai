#!/usr/bin/env tsx

/**
 * Test script to check LinkedIn session status
 * Usage: npx tsx scripts/test-session.ts
 */

import { withLinkedIn } from "../src/utils/playwright/context.js";

async function testSession() {
  console.log("🔍 Testing LinkedIn session status...");
  
  try {
    const result = await withLinkedIn(async (ctx, page) => {
      console.log("✅ Session is valid - LinkedIn is accessible");
      return { status: "valid", url: page.url() };
    }, { headless: false, traceLabel: "session-test" });
    
    console.log("📊 Session test result:", result);
  } catch (error) {
    console.error("❌ Session test failed:", error);
    
    if (error instanceof Error) {
      if (error.message.includes("Session invalid") || error.message.includes("redirected to login")) {
        console.log("\n🔧 To fix this:");
        console.log("1. Run: HEADFUL=1 npx tsx scripts/test-session.ts");
        console.log("2. Log in manually in the browser window");
        console.log("3. Or use the 'Clear Session' button in the frontend");
      }
    }
  }
}

testSession().catch(console.error);
