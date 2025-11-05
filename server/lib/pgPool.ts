// Load .env for scripts and server alike (so DATABASE_URL is available)
import "dotenv/config";
import { Pool } from "pg";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "url";
import path from "node:path";
import { tryURL } from "./urlSafe.ts";
import { createFixedDatabasePool } from "./dbConnectionFixer.ts";

const __filename = fileURLToPath(import.meta.url);

// Only remove problematic PG_* values (like PGHOST=postgresql)
console.log("[pgPool] Before cleanup - PGHOST:", process.env.PGHOST);
if (process.env.PGHOST === "postgresql") {
  console.warn(`[pgPool] removing problematic PGHOST=postgresql`);
  delete (process.env as any).PGHOST;
}
console.log("[pgPool] After cleanup - PGHOST:", process.env.PGHOST);

// Log the connection configuration before creating the pool
console.log("[DB-CONNECT]", { 
  from: __filename, 
  cfg: { 
    host: process.env.PGHOST, 
    port: process.env.PGPORT, 
    database: process.env.PGDATABASE, 
    user: process.env.PGUSER 
  },
  connectionString: process.env.DATABASE_URL ? "SET" : "MISSING"
});

function findPath(p?: string) {
  if (!p) return null;
  const candidates = [
    p,
    path.resolve(process.cwd(), p),
    path.resolve(process.cwd(), "server", p),
  ];
  for (const c of candidates) if (existsSync(c)) return c;
  return null;
}

const insecure = process.env.PG_SSL_INSECURE === "1";
const rawCa = process.env.PG_SSL_CA || process.env.NODE_EXTRA_CA_CERTS || "";
const caPath = findPath(rawCa);

let ssl: any;
if (insecure) {
  ssl = { rejectUnauthorized: false }; // ❗ DEV ONLY
} else if (caPath) {
  ssl = { ca: readFileSync(caPath, "utf8"), rejectUnauthorized: true };
} else {
  ssl = { rejectUnauthorized: true };   // system CAs
}

// Parse DATABASE_URL and remove SSL mode to prevent conflicts
let connectionString = process.env.DATABASE_URL || "";
if (connectionString) {
  try {
    const url = tryURL(connectionString);
    if (url) {
      // Remove sslmode parameter to prevent conflicts with our explicit SSL config
      url.searchParams.delete('sslmode');
      connectionString = url.toString();
    }
  } catch {
    // If URL parsing fails, use original string
  }
}

console.log("[DB-CONNECT] Creating Pool with:", {
  connectionString: connectionString ? "SET" : "MISSING",
  ssl: ssl ? "CONFIGURED" : "DEFAULT",
  from: __filename
});

// Debug: log the actual connectionString (masked)
const maskedUrl = connectionString ? connectionString.replace(/:[^@]+@/, ":***@") : "MISSING";
console.log("[DB-CONNECT] connectionString:", maskedUrl);

// Create pool with connection fixer
let pool: Pool;
try {
  console.log("[pgPool] Attempting to create pool with connection fixer...");
  pool = createFixedDatabasePool();
  console.log("[pgPool] Pool created successfully with fixer");
} catch (e) {
  const msg = (e instanceof Error) ? e.message : String(e);
  console.warn("[pgPool] Connection fixer failed, falling back to original method:", msg);
  
  // Fallback to original method
  if (!connectionString) {
    throw new Error("DATABASE_URL not set");
  }

  // Parse the connection string to get individual components
  let poolConfig: any = { ssl };
  try {
    const url = new URL(connectionString);
    poolConfig.host = url.hostname;
    poolConfig.port = parseInt(url.port) || 5432;
    poolConfig.database = url.pathname.replace(/^\//, '') || 'postgres';
    poolConfig.user = url.username;
    poolConfig.password = url.password;
    console.log("[DB-CONNECT] Using explicit config:", {
      host: poolConfig.host,
      port: poolConfig.port,
      database: poolConfig.database,
      user: poolConfig.user,
      password: poolConfig.password ? "SET" : "MISSING"
    });
  } catch (e) {
    console.warn("[DB-CONNECT] Failed to parse connectionString, using as-is");
    poolConfig.connectionString = connectionString;
  }

  pool = new Pool(poolConfig);
}

// log once on first import
(function logSslMode() {
  // Summarize DB target (no secrets)
  try {
    const dburl = process.env.DATABASE_URL || "";
    const u = dburl ? new URL(dburl) : null;
    const host = u?.hostname || "(unset)";
    const port = u?.port || "(unset)";
    const db   = u?.pathname?.slice(1) || "(unset)";
    console.log(`[pgPool] DB target: host=${host} port=${port} db=${db}`);
  } catch {
    console.log(`[pgPool] DB target: (invalid or unset DATABASE_URL)`);
  }
  const mode = insecure
    ? "INSECURE (rejectUnauthorized: false) — DEV ONLY"
    : caPath
      ? `SECURE (custom CA: ${caPath})`
      : "SECURE (system CAs)";
  console.log(`[pgPool] SSL mode: ${mode}`);
  if (!insecure && !caPath) {
    console.log("[pgPool] Tip: Behind a corporate proxy? Set PG_SSL_CA=<path-to-your-root-CA.pem>");
  }
})();

export default pool;