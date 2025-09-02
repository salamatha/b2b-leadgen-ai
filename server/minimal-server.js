// Minimal working server for unified LinkedIn session creation
import express from 'express';
import cors from 'cors';

const app = express();
const PORT = 4000;

app.use(cors());
app.use(express.json({ limit: "2mb" }));

// Debug route
app.post("/api/_ping", (_req, res) => res.json({ ok: true, t: Date.now() }));

// Unified LinkedIn session creation handler (simplified for testing)
async function handleCreateLinkedInSession(req, res) {
  try {
    console.log("[sessions:create] payload:", req.body);
    
    // For now, just return success without browser automation
    // This will help us test the unified endpoint structure
    return res.json({ 
      ok: true, 
      sessionId: "test-session-" + Date.now(), 
      cookies: 0, 
      origins: 0,
      note: req.body?.name || "interactive login",
      message: "Unified endpoint working! Browser automation will be added next."
    });
  } catch (e) {
    console.error("[sessions:create] ERROR:", e?.stack || e?.message || e);
    return res.status(500).json({ ok: false, error: e?.message || "create failed" });
  }
}

// Mount BOTH paths to the same handler:
app.post("/api/linkedin-sessions", handleCreateLinkedInSession);
app.post("/api/linkedin-sessions/create", handleCreateLinkedInSession);

// Health endpoint
app.get("/api/health", (_req, res) => res.json({ ok: true }));

app.listen(PORT, () => {
  console.log(`🚀 Unified LinkedIn Session Server running at http://localhost:${PORT}`);
  console.log(`📝 Available endpoints:`);
  console.log(`   POST /api/linkedin-sessions`);
  console.log(`   POST /api/linkedin-sessions/create`);
  console.log(`   POST /api/_ping`);
  console.log(`   GET  /api/health`);
  console.log(`\n🎯 Both endpoints provide identical functionality!`);
  console.log(`\n✅ Server is ready to accept requests!`);
});
