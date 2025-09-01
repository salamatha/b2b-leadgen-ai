// server/index.ts
import "dotenv/config";
import express from "express";
import cors from "cors";

import authRoutes from "./routes/auth.ts";
import linkedinRoutes from "./routes/linkedin.ts";
import exportRoutes from "./routes/export.ts";
import smtpRoutes from "./routes/smtp.ts";
import outreachRoutes from "./routes/outreach.ts";
import scheduleRoutes from "./routes/schedules.ts";
import profileRoutes from "./routes/profile.ts";
import enrichmentRoutes from "./routes/enrichment.ts";
import leadHunterRoutes from "./routes/leadHunter.ts";
import leadHunterChatRoutes from "./routes/leadHunterChat.ts";
import leadHunterAIRoutes from "./routes/leadHunterAI.ts";

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());

// Accept JSON and also text/plain bodies that contain JSON
app.use(express.json({ type: ["application/json", "text/plain"], limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));


// Simple request logger (helps debug payload issues)
app.use((req, _res, next) => {
  try {
    const ct = req.headers["content-type"] || "";
    const body =
      typeof req.body === "string" ? req.body.slice(0, 500) : JSON.stringify(req.body).slice(0, 500);
    console.log(`[REQ] ${req.method} ${req.originalUrl} :: ${ct}\n`, body);
  } catch {}
  // If body arrived as a raw JSON string, try to parse
  if (typeof req.body === "string") {
    try { req.body = JSON.parse(req.body); } catch {}
  }
  next();
});

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/linkedin", linkedinRoutes);
app.use("/api/export", exportRoutes);
app.use("/api/smtp", smtpRoutes);
app.use("/api/outreach", outreachRoutes);
app.use("/api/schedules", scheduleRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/enrichment", enrichmentRoutes);

// Lead Hunter
app.use("/api/lead-hunter", leadHunterRoutes);
app.use("/api/lead-hunter", leadHunterChatRoutes);
app.use("/api/lead-hunter", leadHunterAIRoutes);

// mount AI-specific routes under /api/lead-hunter/ai
app.use("/api/lead-hunter/ai", leadHunterAIRoutes);

// Health + root
app.get("/api/health", (_req, res) => res.json({ ok: true }));
app.get("/", (_req, res) => res.send("Server up"));

// server/index.ts — after all app.use('/api/..') routes

// 404 for anything not handled above
app.use((req, res) => {
  res.status(404).json({ ok: false, error: "Not Found", path: req.originalUrl });
});

// Error handler (never leak HTML)
app.use((err: any, _req: any, res: any, _next: any) => {
  console.error("API error:", err);
  const status = Number(err?.status || err?.statusCode) || 500;
  res.status(status).json({
    ok: false,
    error: err?.message || "Internal error",
    code: err?.code,
  });
});


// 👇 add this near the very end of server/index.ts, before app.listen(...)
app.use((err: any, req: any, res: any, next: any) => {
  // Log once on the server
  console.error("UNCAUGHT ERROR:", err?.stack || err);

  if (res.headersSent) return next(err);

  // Always reply JSON (never HTML)
  const status = err?.status || err?.statusCode || 500;
  res
    .status(status)
    .type("application/json")
    .send({
      ok: false,
      error: err?.message || "Internal Server Error",
      code: err?.code,
    });
});

app.listen(PORT, () => {
  console.log(`🚀 Backend running at http://localhost:${PORT}`);
});

// ⚠️ Do NOT export a router from this file.
