import "./env.ts";
import express from "express";
import cors from "cors";
import { logger } from './lib/simpleErrorHandler.ts';
import { initSessionRepo, sessionRepo } from "./data/sessionRepo.ts";
import { ensureAssistantTables } from "./data/memoryRepo.ts";
import urlJsonStrict from "./routes/urlJsonStrict.ts";
import auth from "./routes/auth.ts";
import "./lib/pgPool.ts"; // ensure SSL mode logs once on boot

const app = express();
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: "10mb" }));
app.use(express.text({ type: "*/*", limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

// Enhanced request logging
app.use((req, res, next) => {
  logger.info('Request received', {
    method: req.method,
    url: req.url,
    ip: req.ip,
    userAgent: req.get('User-Agent')
  });
  next();
});

// Health check and admin routes removed (files deleted)

// Log API calls
app.use((req, _res, next) => {
  if (req.originalUrl.startsWith("/api")) {
    console.log(`[api] ${req.method} ${req.originalUrl}`);
  }
  next();
});

// Simplified auth middleware (no LinkedIn session management)
const AUTH_RE = /(login|auth|authorize|browser|oauth|signin|sign-in|open)/i;
app.use("/api", async (req, res, next) => {
  if (!AUTH_RE.test(req.path)) return next();

  // Accept any method and CORS preflight
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method === "HEAD")    return res.status(200).end();

  // For now, allow all requests (simplified)
  return next();
});

// Root health aliases (already present in your app—keep if you have them)
const healthPayload = () => ({ ok: true, service: "backend", ts: Date.now() });
["_ping","_status","_health","ping","status","health"].forEach(p =>
  app.all(`/${p}`, (req, res) => {
    if (req.method === "OPTIONS") return res.status(204).end();
    if (req.method === "HEAD")    return res.status(200).end();
    return res.json(healthPayload());
  })
);

// Mount auth routes
app.use("/api/auth", auth);

// Mount main assistant route
app.use("/api", urlJsonStrict);

// JSON 404
app.use("/api", (req, res) => res.status(404).json({ ok:false, error:`No such route: ${req.method} ${req.originalUrl}` }));

// Boot
(async () => {
  // Quick connectivity probe (after bootstrap)
  try {
    const pool = (await import("./lib/pgPool.ts")).default;
    const result = await pool.query(
      `select table_name from information_schema.tables where table_schema='public' order by 1 limit 10`
    );
    console.log("[db] probe ok. (sample tables)", result.rows);
  } catch (e:any) {
    console.error("db:error", e);
  }

  try {
    await initSessionRepo();
    await ensureAssistantTables();
    console.log(`[boot] session source: ${sessionRepo.chosenSource()}`);
    console.log(`[boot] sessions: total=${await sessionRepo.countTotal()} withStorage=${await sessionRepo.countWithStorage()}`);
  } catch (e: any) {
    console.warn(`[boot] session initialization failed:`, e?.message || e);
    console.log(`[boot] continuing without session management...`);
  }

  const port = Number(process.env.PORT || 4000);
  const server = app.listen(port, () => console.log(`[server] listening on ${port}`));
  
  // generous timeouts
  // @ts-ignore
  server.requestTimeout = 0;
  // @ts-ignore
  server.keepAliveTimeout = 65_000;
  // @ts-ignore
  server.headersTimeout = 66_000;
})();
