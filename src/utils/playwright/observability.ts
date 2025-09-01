// src/utils/playwright/observability.ts
import type { BrowserContext } from "playwright";
import fs from "fs";
import path from "path";

const ART_DIR = path.resolve("artifacts");
if (!fs.existsSync(ART_DIR)) fs.mkdirSync(ART_DIR, { recursive: true });

/**
 * Starts Playwright tracing with comprehensive capture options
 * @param ctx Browser context to trace
 * @param label Label for the trace
 */
export async function startTracing(ctx: BrowserContext, label: string): Promise<void> {
  await ctx.tracing.start({ 
    screenshots: true, 
    snapshots: true, 
    sources: true, 
    title: label 
  });
  console.log(`[Observability] Started tracing: ${label}`);
}

/**
 * Stops tracing and saves the trace file to artifacts directory
 * @param ctx Browser context to stop tracing
 * @param label Label for the trace file
 * @returns Promise<string> path to the saved trace file
 */
export async function stopTracing(ctx: BrowserContext, label: string): Promise<string> {
  const timestamp = Date.now();
  const file = path.join(ART_DIR, `trace-${label}-${timestamp}.zip`);
  await ctx.tracing.stop({ path: file });
  console.log(`[Observability] Trace saved: ${file}`);
  return file;
}
