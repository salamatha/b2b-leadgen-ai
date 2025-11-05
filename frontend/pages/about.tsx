import Link from "next/link";
import { useEffect, useState } from "react";
import type { GetServerSideProps } from "next";

type ContentProps = { initialContent?: any|null };

export default function About({ initialContent }: ContentProps) {
  const [hero, setHero] = useState<{ title: string; subtitle: string } | null>(initialContent?.hero || null);
  const [sections, setSections] = useState<any[] | null>(initialContent?.sections || null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (initialContent?.ok) return;
        const r = await fetch('/api/content?slug=about');
        const j = await r.json();
        if (alive && j?.ok) {
          if (j?.hero) setHero({ title: j.hero.title || '', subtitle: j.hero.subtitle || '' });
          if (Array.isArray(j?.sections)) setSections(j.sections);
        }
      } catch {}
    })();
    return () => { alive = false; };
  }, []);

  return (
    <div className="min-h-screen bg-bg">
      {/* Hero Section */}
      <section className="py-20 bg-gradient-to-r from-primary to-primary-600 text-white">
        <div className="container mx-auto px-6 text-center">
          <h1 className="text-5xl font-bold mb-6">{hero?.title || 'About Our AI Search Builder'}</h1>
          <p className="text-lg mb-8 max-w-3xl mx-auto">
            {hero?.subtitle || "We're revolutionizing how businesses find prospects on LinkedIn by making complex search queries as simple as natural language."}
          </p>
        </div>
      </section>

      {/* Mission Section */}
      <section className="py-16 bg-surface">
        <div className="container mx-auto px-6">
          <div className="max-w-4xl mx-auto">
            <h2 className="text-3xl font-bold mb-8 text-center text-text">{(sections?.find((s:any)=>s.key==='mission')?.heading)||'Our Mission'}</h2>
            <div className="card p-8">
              <p className="text-lg text-muted mb-6">
                {(sections?.find((s:any)=>s.key==='mission')?.content_json?.body) ||
                 "LinkedIn's search system is powerful but complex. We translate intent into precise URLs with correct facets and parameters."}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Technology Section */}
      <section className="py-16 bg-bg">
        <div className="container mx-auto px-6">
          <h2 className="text-3xl font-bold mb-12 text-center text-text">{(sections?.find((s:any)=>s.key==='technology')?.heading)||'How It Works'}</h2>
          <div className="grid md:grid-cols-2 gap-12 max-w-6xl mx-auto">
            <div className="card p-8">
              <h3 className="text-2xl font-semibold mb-6 text-text">AI-Powered Processing</h3>
              <div className="space-y-4">
                <div className="flex items-start gap-4">
                  <div className="w-8 h-8 bg-primary text-white rounded-full flex items-center justify-center text-sm font-bold">1</div>
                  <div>
                    <h4 className="font-medium text-text mb-2">Natural Language Understanding</h4>
                    <p className="text-muted">Our AI parses your search intent, identifying entities, relationships, and requirements.</p>
                  </div>
                </div>
                <div className="flex items-start gap-4">
                  <div className="w-8 h-8 bg-primary text-white rounded-full flex items-center justify-center text-sm font-bold">2</div>
                  <div>
                    <h4 className="font-medium text-text mb-2">Facet Detection</h4>
                    <p className="text-muted">Automatically maps locations, industries, company sizes, and keywords to LinkedIn's facet system.</p>
                  </div>
                </div>
                <div className="flex items-start gap-4">
                  <div className="w-8 h-8 bg-primary text-white rounded-full flex items-center justify-center text-sm font-bold">3</div>
                  <div>
                    <h4 className="font-medium text-text mb-2">URL Construction</h4>
                    <p className="text-muted">Builds precise LinkedIn search URLs with proper encoding and parameter formatting.</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="card p-8">
              <h3 className="text-2xl font-semibold mb-6 text-text">Smart Features</h3>
              <div className="space-y-4">
                <div className="flex items-start gap-4">
                  <div className="w-8 h-8 bg-success text-white rounded-full flex items-center justify-center text-sm">✓</div>
                  <div>
                    <h4 className="font-medium text-text mb-2">Location Intelligence</h4>
                    <p className="text-muted">Resolves country and city names to LinkedIn geoId codes automatically.</p>
                  </div>
                </div>
                <div className="flex items-start gap-4">
                  <div className="w-8 h-8 bg-success text-white rounded-full flex items-center justify-center text-sm">✓</div>
                  <div>
                    <h4 className="font-medium text-text mb-2">Industry Mapping</h4>
                    <p className="text-muted">Converts industry descriptions to LinkedIn's industry classification codes.</p>
                  </div>
                </div>
                <div className="flex items-start gap-4">
                  <div className="w-8 h-8 bg-success text-white rounded-full flex items-center justify-center text-sm">✓</div>
                  <div>
                    <h4 className="font-medium text-text mb-2">Boolean Logic</h4>
                    <p className="text-muted">Supports complex keyword combinations with AND, OR, and parentheses grouping.</p>
                  </div>
                </div>
                <div className="flex items-start gap-4">
                  <div className="w-8 h-8 bg-success text-white rounded-full flex items-center justify-center text-sm">✓</div>
                  <div>
                    <h4 className="font-medium text-text mb-2">Session Management</h4>
                    <p className="text-muted">Store and manage multiple LinkedIn sessions for seamless search execution.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Use Cases Section */}
      <section className="py-16 bg-surface">
        <div className="container mx-auto px-6">
          <h2 className="text-3xl font-bold mb-12 text-center text-text">{(sections?.find((s:any)=>s.key==='use_cases')?.heading)||'Who Benefits'}</h2>
          <div className="grid md:grid-cols-3 gap-8 max-w-6xl mx-auto">
            <div className="card p-6 text-center">
              <div className="w-16 h-16 bg-primary text-white rounded-full flex items-center justify-center mx-auto mb-4 text-2xl">💼</div>
              <h3 className="text-xl font-semibold mb-4 text-text">Sales Professionals</h3>
              <p className="text-muted">
                Find decision-makers at target companies with precise location, industry, and company size filters.
              </p>
            </div>
            <div className="card p-6 text-center">
              <div className="w-16 h-16 bg-primary text-white rounded-full flex items-center justify-center mx-auto mb-4 text-2xl">👥</div>
              <h3 className="text-xl font-semibold mb-4 text-text">Recruiters</h3>
              <p className="text-muted">
                Locate candidates with specific skills, experience levels, and geographic preferences.
              </p>
            </div>
            <div className="card p-6 text-center">
              <div className="w-16 h-16 bg-primary text-white rounded-full flex items-center justify-center mx-auto mb-4 text-2xl">🤝</div>
              <h3 className="text-xl font-semibold mb-4 text-text">Business Development</h3>
              <p className="text-muted">
                Identify potential partners, clients, and market opportunities with targeted searches.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-16 bg-primary text-white">
        <div className="container mx-auto px-6 text-center">
          <h2 className="text-3xl font-bold mb-6">Ready to Transform Your LinkedIn Search?</h2>
          <p className="text-lg mb-8 max-w-2xl mx-auto">
            Join thousands of professionals who are already using AI to find better prospects faster.
          </p>
          <div className="flex gap-4 justify-center">
            <Link href="/auth/signup" className="btn bg-white text-primary hover:bg-primary-50">
              Get Started Free
            </Link>
            <Link href="/dashboard/hunter" className="btn btn-outline border-white text-white hover:bg-white hover:text-primary">
              Try Demo
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

export const getServerSideProps: GetServerSideProps = async (ctx) => {
  try {
    const proto = (ctx.req.headers['x-forwarded-proto'] as string) || 'http';
    const host = ctx.req.headers.host;
    const base = `${proto}://${host}`;
    const res = await fetch(`${base}/api/content?slug=about`);
    const initialContent = await res.json();
    return { props: { initialContent } };
  } catch {
    return { props: { initialContent: null } };
  }
};
