"use client";

import { useEffect, useState } from "react";

type Progress =
  | { status: "launching" | "waiting_login" | "saving"; message?: string; sessionId?: string | null }
  | { status: "done"; message?: string; sessionId?: string | null }
  | { status: "error"; message?: string; sessionId?: string | null };

export default function SessionManager() {
  const [status, setStatus] = useState<string>("");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [backendOk, setBackendOk] = useState<boolean | null>(null);

  // ping backend every 30s so we can show a green/red badge
  useEffect(() => {
    let alive = true;
    const ping = async () => {
      try {
        const r = await fetch("/api/_ping", { method: "POST" });
        setBackendOk(r.ok);
      } catch {
        setBackendOk(false);
      }
      if (alive) setTimeout(ping, 30000);
    };
    ping();
    return () => { alive = false; };
  }, []);

  const pollStatus = () => {
    let tries = 0;
    const id = setInterval(async () => {
      tries++;
      try {
        const r = await fetch("/api/linkedin-sessions/status");
        const j = await r.json();
        const p: Progress | undefined = j?.progress;
        if (!p) return;
        if (p.status === "launching") setStatus(p.message || "Opening browser…");
        if (p.status === "waiting_login") setStatus(p.message || "Waiting for login…");
        if (p.status === "saving") setStatus(p.message || "Saving session…");
        if (p.status === "done") { setStatus(p.message || "✅ Session saved"); setSessionId(p.sessionId ?? null); clearInterval(id); setBusy(false); }
        if (p.status === "error") { setStatus(`❌ ${p.message || "Failed"}`); clearInterval(id); setBusy(false); }
      } catch { /* ignore transient errors */ }
      if (tries > 300) { // ~15 minutes
        clearInterval(id);
        setBusy(false);
        setStatus("Timed out waiting for login");
      }
    }, 3000);
  };

  const createSession = async () => {
    setBusy(true);
    setSessionId(null);
    setStatus("Starting…");
    try {
      const res = await fetch("/api/linkedin-sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "UI create" }),
      });
      const text = await res.text();
      let data: any;
      try { data = JSON.parse(text); } catch { throw new Error(`Non-JSON response: ${text.slice(0,120)}…`); }
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setStatus("Browser opened. Please log in to LinkedIn…");
      pollStatus();
    } catch (e: any) {
      setBusy(false);
      setStatus(`❌ ${e?.message || "Failed to start"}`);
    }
  };

  return (
    <div style={{ padding: 12, border: "1px solid #eee", borderRadius: 8 }}>
      <div style={{ marginBottom: 8 }}>
        Backend:{" "}
        {backendOk === null ? "…" : backendOk ? "✅ reachable" : "❌ offline (start server on :4000)"}
      </div>
      <button onClick={createSession} disabled={busy} style={{ padding: "8px 12px" }}>
        {busy ? "Working…" : "Create Session"}
      </button>
      <div style={{ marginTop: 8 }}>{status}</div>
      {sessionId && <div style={{ marginTop: 4 }}>Session ID: <code>{sessionId}</code></div>}
    </div>
  );
}
