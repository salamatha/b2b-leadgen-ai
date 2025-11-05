import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";

export default function SignIn() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  // If already logged in, go straight to dashboard
  useEffect(() => {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    if (token) router.replace("/dashboard");
  }, [router]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrMsg(null);

    try {
      const res = await fetch(`/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });

      const text = await res.text(); // more robust than res.json()
      let json: any;
      try {
        json = JSON.parse(text);
      } catch {
        throw new Error(
          `Server did not return JSON (status ${res.status}). Body: ${text.slice(0, 120)}`
        );
      }

      if (!res.ok) throw new Error(json.error || `Login failed (status ${res.status})`);

      // Persist token
      localStorage.setItem("token", json.token);

      // Ensure a valid UUID is stored as userId
      const v4 = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      const serverUid: string | undefined = json?.user?.id || json?.userId;
      let uid = localStorage.getItem("userId") || "";
      if (serverUid && v4.test(serverUid)) {
        uid = serverUid;
      } else {
        if (!uid || !v4.test(uid)) {
          // Generate a deterministic v4-like UUID if crypto.randomUUID is unavailable
          const gen = () => {
            if (typeof crypto !== 'undefined' && (crypto as any).randomUUID) return (crypto as any).randomUUID();
            const r = () => Math.floor((1 + Math.random()) * 0x10000).toString(16).substring(1);
            return `${r()}${r()}-${r()}-4${r().slice(0,3)}-${((8 + Math.random()*4)|0).toString(16)}${r().slice(0,3)}-${r()}${r()}${r()}`;
          };
          uid = gen();
        }
      }
      localStorage.setItem("userId", uid);

      // Redirect
      window.location.href = "/dashboard";
    } catch (e: any) {
      setErrMsg(e.message || "Login failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="container py-12">
      <div className="max-w-md mx-auto card p-6">
        <h1 className="text-2xl font-serif text-brand-900 mb-2">Sign in</h1>
        <p className="text-sm text-slate-600 mb-6">
          Welcome back. Enter your credentials to continue.
        </p>

        {errMsg && (
          <div className="mb-4 p-3 rounded bg-red-50 text-red-700 text-sm border border-red-200">
            {errMsg}
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-3">
          <input
            type="email"
            className="input"
            placeholder="Email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />

          <input
            type="password"
            className="input"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
            minLength={6}
          />

          <button className="btn btn-primary w-full" disabled={busy}>
            {busy ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <div className="text-sm text-slate-600 mt-4">
          Don’t have an account?{" "}
          <Link href="/auth/signup" className="text-brand-900 hover:underline">
            Sign up
          </Link>
        </div>
      </div>
    </main>
  );
}
