import type { AppProps } from "next/app";
import { AuthProvider } from "../lib/auth";
import Header from "../components/Header";
import "../styles/globals.css";
import "../debug/errorTap";

export default function MyApp({ Component, pageProps }: AppProps) {
  return (
    <AuthProvider>
      <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
        <Header />
        <Component {...pageProps} />
      </div>
    </AuthProvider>
  );
}
