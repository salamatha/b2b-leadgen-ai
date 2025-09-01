import type { BrowserContext } from "playwright";
import fs from "fs";
import path from "path";

const ART_DIR = path.resolve("artifacts");
if (!fs.existsSync(ART_DIR)) fs.mkdirSync(ART_DIR, { recursive: true });

export async function startTracing(ctx: BrowserContext, label: string) {
  await ctx.tracing.start({ screenshots: true, snapshots: true, sources: true, title: label });
}

export async function stopTracing(ctx: BrowserContext, label: string) {
  const file = path.join(ART_DIR, `trace-${label}-${Date.now()}.zip`);
  await ctx.tracing.stop({ path: file });
  return file;
}
