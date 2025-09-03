// frontend/components/PortalSignIn.tsx  (adjust your file path)
"use client";
import { useState } from "react";

export default function PortalSignIn() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault(); // ⬅️ prevent default POST /api
    setMsg(null); setBusy(true);
    try {
      // Use real auth endpoint
      const r = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j?.error || `HTTP ${r.status}`);
      setMsg(`Signed in successfully! ${j.message}`);
    } catch (err:any) {
      setMsg(err?.message || "Sign-in failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit}> {/* no action attribute */}
      <h2>Sign in</h2>
      <input
        type="email"
        value={email}
        onChange={e=>setEmail(e.target.value)}
        placeholder="Email"
        required
      />
      <input
        type="password"
        value={password}
        onChange={e=>setPassword(e.target.value)}
        placeholder="Password"
        required
      />
      <button type="submit" disabled={busy}>
        {busy ? "Signing in…" : "Sign in"}
      </button>
      {msg && <div>{msg}</div>}
    </form>
  );
}
