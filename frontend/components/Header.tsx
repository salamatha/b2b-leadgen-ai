import Link from "next/link";
import { useRouter } from "next/router";
import { useEffect, useState } from "react";
import { useAuth } from "../lib/auth";

const publicNav = [
  { href: "/", label: "Home" },
  { href: "/services", label: "Services" },
  { href: "/about", label: "About" },
  { href: "/pricing", label: "Pricing" },
];

function isPrivatePath(pathname: string) {
  return (
    pathname === "/dashboard" ||
    pathname.startsWith("/dashboard/") ||
    pathname === "/agents"
  );
}

export default function Header() {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [authed, setAuthed] = useState(false);
  const { userId, signOut } = useAuth();
  const [email, setEmail] = useState<string>("");
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      setAuthed(!!localStorage.getItem("token"));
    } catch {
      setAuthed(false);
    }
  }, []);

  useEffect(() => {
    // Load email for header display
    (async () => {
      try {
        if (!userId) return;
        const res = await fetch('/api/auth/me', { headers: { 'x-user-id': userId } });
        const j = await res.json();
        if (res.ok && j?.user?.email) setEmail(j.user.email);
      } catch {}
    })();
  }, [userId]);

  // Avoid hydration mismatch: render a neutral header until mounted
  if (!mounted) {
    return (
      <header className="border-b bg-white/70 backdrop-blur supports-[backdrop-filter]:bg-white/60">
        <div className="container mx-auto flex items-center justify-between py-3 px-4">
          <span className="font-serif text-xl text-brand-900">B2B Leadgen AI</span>
          <div className="h-8 w-32" />
        </div>
      </header>
    );
  }

  return (
    <header className="border-b border-border bg-surface/80 backdrop-blur supports-[backdrop-filter]:bg-surface/60">
      <div className="container mx-auto flex items-center justify-between py-3 px-4">
        <Link href="/" className="font-serif text-xl text-text font-semibold">
          B2B Leadgen AI
        </Link>

        {!isPrivatePath(router.pathname) && (
          <nav className="hidden md:flex items-center gap-5 text-sm">
            {publicNav.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                className={`hover:text-primary transition-colors duration-200 ${
                  router.pathname === n.href ? "text-primary font-medium" : "text-muted"
                }`}
              >
                {n.label}
              </Link>
            ))}
          </nav>
        )}

                <div className="flex items-center gap-3">
                  {!authed ? (
            <>
              <Link href="/auth/signin" className="btn btn-secondary">
                Sign in
              </Link>
              <Link href="/auth/signup" className="btn btn-primary">
                Sign up
              </Link>
            </>
          ) : (
                    <div className="flex items-center gap-3">
                      <span className="text-sm text-muted hidden sm:inline">{email || 'Account'}</span>
              <div className="relative">
                <button className="btn btn-secondary px-3" onClick={() => setMenuOpen(v=>!v)} title="Settings">⚙️</button>
                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-40 bg-surface border border-border rounded-lg shadow-md text-sm z-50">
                            <Link href="/" className="block px-3 py-2 hover:bg-primary-50 transition-colors duration-150" onClick={()=>setMenuOpen(false)}>Home</Link>
                            <Link href="/dashboard" className="block px-3 py-2 hover:bg-primary-50 transition-colors duration-150" onClick={()=>setMenuOpen(false)}>Dashboard</Link>
                    <Link href="/dashboard/profile" className="block px-3 py-2 hover:bg-primary-50 transition-colors duration-150" onClick={()=>setMenuOpen(false)}>Profile</Link>
                    <button className="block w-full text-left px-3 py-2 hover:bg-primary-50 transition-colors duration-150" onClick={() => { setMenuOpen(false); signOut(); }}>Logout</button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
