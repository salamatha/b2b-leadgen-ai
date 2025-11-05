import dotenv from "dotenv";
import { fileURLToPath } from "url";
import path from "node:path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Force .env from the server directory
const envPath = path.join(__dirname, ".env");
dotenv.config({ path: envPath });

// Loud diagnostics
const masked = (url?: string) => {
  if (!url) return "";
  try {
    const u = new URL(url);
    if (u.password) u.password = "***";
    if (u.username) u.username = "***";
    return u.toString();
  } catch {
    return url.replace(/:[^@]+@/, ":***@");
  }
};

console.log("[env] loaded", envPath);
console.log("[env] DATABASE_URL =", masked(process.env.DATABASE_URL));
console.log("[env] NODE_ENV =", process.env.NODE_ENV || "(unset)");
