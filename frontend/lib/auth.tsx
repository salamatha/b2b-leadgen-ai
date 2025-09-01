import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/router";

type AuthCtx = {
  authed: boolean;
  token: string | null;
  userId: string | null;
  setToken: (t: string | null, uid?: string | null) => void;
  signIn: (t: string, uid: string) => void;
  signOut: () => void;
};

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();

  const [token, setTokenState] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const authed = !!token;

  // Load from localStorage on mount and subscribe to storage changes
  useEffect(() => {
    try {
      const t = localStorage.getItem("token");
      const uid = localStorage.getItem("userId");
      setTokenState(t);
      setUserId(uid);
    } catch {}

    const onStorage = (e: StorageEvent) => {
      if (e.key === "token" || e.key === "userId") {
        try {
          setTokenState(localStorage.getItem("token"));
          setUserId(localStorage.getItem("userId"));
        } catch {}
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const setToken = (t: string | null, uid?: string | null) => {
    setTokenState(t);
    try {
      if (t) localStorage.setItem("token", t);
      else localStorage.removeItem("token");
      if (uid !== undefined) {
        setUserId(uid);
        if (uid) localStorage.setItem("userId", uid);
        else localStorage.removeItem("userId");
      }
    } catch {}
  };

  const signIn = (t: string, uid: string) => setToken(t, uid);

  const signOut = () => {
    setToken(null, null);
    try {
      localStorage.removeItem("token");
      localStorage.removeItem("userId");
    } catch {}
    // Send user home, then let router settle on a safe page
    if (router.pathname.startsWith("/dashboard") || router.pathname === "/agents") {
      router.replace("/auth/signin").catch(() => {});
    } else {
      router.replace("/").catch(() => {});
    }
  };

  const value = useMemo<AuthCtx>(
    () => ({ authed, token, userId, setToken, signIn, signOut }),
    [authed, token, userId]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth must be used inside <AuthProvider>");
  return v;
}
