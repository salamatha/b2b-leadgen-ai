import Link from "next/link";
import { useEffect, useState } from "react";
import type { GetServerSideProps } from "next";

type ContentProps = { initialContent?: any|null };

export default function Services({ initialContent }: ContentProps) {
  const [hero, setHero] = useState<{ title: string; subtitle: string } | null>(initialContent?.hero || null);
  const [sections, setSections] = useState<any[] | null>(initialContent?.sections || null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (initialContent?.ok) return;
        const r = await fetch('/api/content?slug=services');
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
          <h1 className="text-5xl font-bold mb-6">{hero?.title || 'Our AI-Powered Services'}</h1>
          <p className="text-lg mb-8 max-w-3xl mx-auto">{hero?.subtitle || 'Transform your LinkedIn prospecting with our comprehensive suite of AI-driven search and lead generation tools.'}</p>
        </div>
      </section>

      {/* Core Services */}
      <section className="py-16 bg-surface">
        <div className="container mx-auto px-6">
          <h2 className="text-3xl font-bold mb-12 text-center text-text">{(sections?.find((s:any)=>s.key==='core_features')?.heading)||'Core Features'}</h2>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8 max-w-6xl mx-auto">
            
            {/* LinkedIn Search Builder */}
            <div className="card p-6">
              <div className="w-12 h-12 bg-primary text-white rounded-lg flex items-center justify-center mb-4 text-xl">🔍</div>
              <h3 className="text-xl font-semibold mb-4 text-text">LinkedIn Search Builder</h3>
              <p className="text-muted mb-4">
                Convert natural language queries into precise LinkedIn search URLs with automatic facet detection and parameter mapping.
              </p>
              <ul className="text-sm text-muted space-y-2">
                <li>• Natural language processing</li>
                <li>• Smart facet detection</li>
                <li>• Location & industry mapping</li>
                <li>• Boolean keyword support</li>
              </ul>
            </div>

            {/* Lead Hunter Forms */}
            <div className="card p-6">
              <div className="w-12 h-12 bg-primary text-white rounded-lg flex items-center justify-center mb-4 text-xl">📋</div>
              <h3 className="text-xl font-semibold mb-4 text-text">Lead Hunter Forms</h3>
              <p className="text-muted mb-4">
                Save and manage search configurations, track conversations, and build reusable templates for consistent lead generation.
              </p>
              <ul className="text-sm text-muted space-y-2">
                <li>• Search form templates</li>
                <li>• Conversation tracking</li>
                <li>• Reusable configurations</li>
                <li>• Progress monitoring</li>
              </ul>
            </div>

            {/* Session Management */}
            <div className="card p-6">
              <div className="w-12 h-12 bg-primary text-white rounded-lg flex items-center justify-center mb-4 text-xl">🔐</div>
              <h3 className="text-xl font-semibold mb-4 text-text">Session Management</h3>
              <p className="text-muted mb-4">
                Manage multiple LinkedIn sessions, store profile data, and maintain authenticated connections for seamless search execution.
              </p>
              <ul className="text-sm text-muted space-y-2">
                <li>• Multiple session support</li>
                <li>• Profile data storage</li>
                <li>• Secure authentication</li>
                <li>• Session switching</li>
              </ul>
            </div>

            {/* AI Facet Resolution */}
            <div className="card p-6">
              <div className="w-12 h-12 bg-primary text-white rounded-lg flex items-center justify-center mb-4 text-xl">🧠</div>
              <h3 className="text-xl font-semibold mb-4 text-text">AI Facet Resolution</h3>
              <p className="text-muted mb-4">
                Intelligent resolution of missing LinkedIn facet codes using JSON mapping, database lookup, and LLM-powered fallbacks.
              </p>
              <ul className="text-sm text-muted space-y-2">
                <li>• JSON → DB → LLM flow</li>
                <li>• Real-time code resolution</li>
                <li>• Verification & validation</li>
                <li>• Auto-learning system</li>
              </ul>
            </div>

            {/* Boolean Logic Engine */}
            <div className="card p-6">
              <div className="w-12 h-12 bg-primary text-white rounded-lg flex items-center justify-center mb-4 text-xl">⚡</div>
              <h3 className="text-xl font-semibold mb-4 text-text">Boolean Logic Engine</h3>
              <p className="text-muted mb-4">
                Advanced keyword processing with AND/OR logic, parentheses grouping, and intelligent term combination for precise searches.
              </p>
              <ul className="text-sm text-muted space-y-2">
                <li>• AND/OR operators</li>
                <li>• Parentheses grouping</li>
                <li>• Term deduplication</li>
                <li>• Smart defaults</li>
              </ul>
            </div>

            {/* URL Construction */}
            <div className="card p-6">
              <div className="w-12 h-12 bg-primary text-white rounded-lg flex items-center justify-center mb-4 text-xl">🔗</div>
              <h3 className="text-xl font-semibold mb-4 text-text">URL Construction</h3>
              <p className="text-muted mb-4">
                Build precise LinkedIn search URLs with proper encoding, parameter formatting, and facet array handling.
              </p>
              <ul className="text-sm text-muted space-y-2">
                <li>• Proper URL encoding</li>
                <li>• Array parameter handling</li>
                <li>• Sanitization & cleanup</li>
                <li>• Validation checks</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Advanced Features */}
      <section className="py-16 bg-bg">
        <div className="container mx-auto px-6">
          <h2 className="text-3xl font-bold mb-12 text-center text-text">{(sections?.find((s:any)=>s.key==='advanced_capabilities')?.heading)||'Advanced Capabilities'}</h2>
          <div className="max-w-4xl mx-auto">
            <div className="grid md:grid-cols-2 gap-8">
              
              <div className="card p-8">
                <h3 className="text-2xl font-semibold mb-6 text-text">Smart Context Management</h3>
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="w-6 h-6 bg-success text-white rounded-full flex items-center justify-center text-xs">✓</div>
                    <div>
                      <h4 className="font-medium text-text">Session State Persistence</h4>
                      <p className="text-sm text-muted">Maintains search context across conversations and page reloads</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <div className="w-6 h-6 bg-success text-white rounded-full flex items-center justify-center text-xs">✓</div>
                    <div>
                      <h4 className="font-medium text-text">Facet Carry-Forward</h4>
                      <p className="text-sm text-muted">Intelligently preserves relevant filters when refining searches</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <div className="w-6 h-6 bg-success text-white rounded-full flex items-center justify-center text-xs">✓</div>
                    <div>
                      <h4 className="font-medium text-text">Root Change Detection</h4>
                      <p className="text-sm text-muted">Automatically resets incompatible facets when switching search types</p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="card p-8">
                <h3 className="text-2xl font-semibold mb-6 text-text">Intelligent Processing</h3>
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="w-6 h-6 bg-success text-white rounded-full flex items-center justify-center text-xs">✓</div>
                    <div>
                      <h4 className="font-medium text-text">Keyword Hygiene</h4>
                      <p className="text-sm text-muted">Filters out location terms and irrelevant words from keyword lists</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <div className="w-6 h-6 bg-success text-white rounded-full flex items-center justify-center text-xs">✓</div>
                    <div>
                      <h4 className="font-medium text-text">Replace Instructions</h4>
                      <p className="text-sm text-muted">Handles "replace X with Y" commands for dynamic search refinement</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <div className="w-6 h-6 bg-success text-white rounded-full flex items-center justify-center text-xs">✓</div>
                    <div>
                      <h4 className="font-medium text-text">Error Recovery</h4>
                      <p className="text-sm text-muted">Robust fallback mechanisms for malformed inputs and edge cases</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Use Cases */}
      <section className="py-16 bg-surface">
        <div className="container mx-auto px-6">
          <h2 className="text-3xl font-bold mb-12 text-center text-text">{(sections?.find((s:any)=>s.key==='use_cases')?.heading)||'Perfect For'}</h2>
          <div className="grid md:grid-cols-3 gap-8 max-w-6xl mx-auto">
            
            <div className="card p-6 text-center">
              <div className="w-16 h-16 bg-primary text-white rounded-full flex items-center justify-center mx-auto mb-4 text-2xl">💼</div>
              <h3 className="text-xl font-semibold mb-4 text-text">Sales Teams</h3>
              <p className="text-muted mb-4">
                Find decision-makers at target companies with precise filters for location, industry, and company size.
              </p>
              <div className="text-sm text-muted">
                <p>• B2B prospecting</p>
                <p>• Account-based marketing</p>
                <p>• Territory planning</p>
              </div>
            </div>

            <div className="card p-6 text-center">
              <div className="w-16 h-16 bg-primary text-white rounded-full flex items-center justify-center mx-auto mb-4 text-2xl">👥</div>
              <h3 className="text-xl font-semibold mb-4 text-text">Recruiters</h3>
              <p className="text-muted mb-4">
                Locate candidates with specific skills, experience levels, and geographic preferences.
              </p>
              <div className="text-sm text-muted">
                <p>• Technical recruiting</p>
                <p>• Executive search</p>
                <p>• Passive candidate sourcing</p>
              </div>
            </div>

            <div className="card p-6 text-center">
              <div className="w-16 h-16 bg-primary text-white rounded-full flex items-center justify-center mx-auto mb-4 text-2xl">🤝</div>
              <h3 className="text-xl font-semibold mb-4 text-text">Business Development</h3>
              <p className="text-muted mb-4">
                Identify potential partners, clients, and market opportunities with targeted searches.
              </p>
              <div className="text-sm text-muted">
                <p>• Partnership identification</p>
                <p>• Market research</p>
                <p>• Competitive analysis</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-16 bg-primary text-white">
        <div className="container mx-auto px-6 text-center">
          <h2 className="text-3xl font-bold mb-6">Ready to Get Started?</h2>
          <p className="text-lg mb-8 max-w-2xl mx-auto">
            Join professionals who are already using AI to find better prospects faster and more accurately.
          </p>
          <div className="flex gap-4 justify-center">
            <Link href="/auth/signup" className="btn bg-white text-primary hover:bg-primary-50">
              Start Free Trial
            </Link>
            <Link href="/dashboard/hunter" className="btn btn-outline border-white text-white hover:bg-white hover:text-primary">
              Try Live Demo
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
    const res = await fetch(`${base}/api/content?slug=services`);
    const initialContent = await res.json();
    return { props: { initialContent } };
  } catch {
    return { props: { initialContent: null } };
  }
};
