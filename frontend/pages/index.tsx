// frontend/pages/index.tsx
import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import type { GetServerSideProps } from "next";
import Link from "next/link";
import { useAuth } from "../lib/auth";

type ContentProps = { initialContent?: any|null };

export default function Home({ initialContent }: ContentProps) {
  const router = useRouter();
  const { userId } = useAuth();
  // removed backend status badge
  const [hero, setHero] = useState<{ title: string; subtitle: string } | null>(initialContent?.hero || null);
  const [sections, setSections] = useState<any[] | null>(initialContent?.sections || null);
  const [plans, setPlans] = useState<any[] | null>(initialContent?.pricing?.plans || null);

  useEffect(() => {
    // Check if user is logged in but don't redirect
    const token = localStorage.getItem("token");
    if (token && !userId) {
      // Wait for auth context to load
      return;
    }
  }, [router, userId]);

  // Fetch DB-backed content (optional); fall back to hardcoded copy
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (initialContent?.ok) return; // already have SSR content
        const r = await fetch('/api/content?slug=home');
        const j = await r.json();
        if (alive && j?.ok) {
          if (j?.hero) setHero({ title: j.hero.title || '', subtitle: j.hero.subtitle || '' });
          if (Array.isArray(j?.sections)) setSections(j.sections);
          if (j?.pricing?.plans) setPlans(j.pricing.plans);
        }
      } catch {}
    })();
    return () => { alive = false; };
  }, []);



  return (
    <div className="min-h-screen bg-bg">
      {/* Hero Section */}
      <section className="bg-gradient-to-r from-primary to-primary-600 text-white py-20">
        <div className="container mx-auto px-6 text-center">
          <h1 className="text-5xl font-bold mb-6">
            {hero?.title || 'AI-Powered LinkedIn Search Builder'}
          </h1>
          <p className="text-lg mb-8">
            {hero?.subtitle || 'Transform natural language into precise LinkedIn searches. Find companies, people, and jobs with AI-powered facet detection and URL generation.'}
          </p>
          
          {/* (connection status badge removed) */}

          {!userId ? (
            <Link
              href="/auth/signin"
              className="btn btn-primary bg-white text-primary hover:bg-primary-50"
            >
              Get Started
            </Link>
          ) : (
            <div className="space-x-4">
              <Link
                href="/dashboard/hunter"
                className="btn btn-primary bg-white text-primary hover:bg-primary-50"
              >
                Start Lead Hunting
              </Link>
              <span className="text-white text-lg">
                Welcome back! Build precise LinkedIn searches with AI.
              </span>
            </div>
          )}
        </div>
      </section>

      {/* Lead Hunter Demo Section - Only for logged-in users */}
      {userId && (
        <section className="py-16 bg-surface">
          <div className="container mx-auto px-6">
            <h2 className="text-3xl font-bold mb-8 text-center text-text">AI-Powered Lead Hunter</h2>
            <div className="max-w-4xl mx-auto">
              <div className="card p-8">
                <h3 className="text-xl font-semibold mb-4 text-text">Transform Your Search Process</h3>
                <p className="text-muted mb-6">
                  Simply describe what you're looking for in natural language, and our AI will build precise LinkedIn search URLs with the right facets, keywords, and filters.
                </p>
                <div className="grid md:grid-cols-2 gap-6 mb-6">
                  <div className="bg-primary-50 p-4 rounded-lg">
                    <h4 className="font-medium text-text mb-2">Example Input:</h4>
                    <p className="text-sm text-muted italic">"Find SAP companies in France with 100+ employees in IT Services"</p>
                  </div>
                  <div className="bg-primary-50 p-4 rounded-lg">
                    <h4 className="font-medium text-text mb-2">AI Output:</h4>
                    <p className="text-sm text-muted italic">Precise LinkedIn URL with companyHqGeo, industryCompanyVertical, companySize facets</p>
                  </div>
                </div>
                <div className="flex gap-4 justify-center">
                  <Link href="/dashboard/hunter" className="btn btn-primary">
                    Try Lead Hunter
                  </Link>
                  <Link href="/dashboard/settings" className="btn btn-outline">
                    Manage Sessions
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* About Section (from DB when available) */}
      <section id="about" className="py-16 bg-surface">
        <div className="container mx-auto px-6 text-center">
          <h2 className="text-3xl font-bold mb-4 text-text">{(sections?.find((s:any)=>s.key==='about')?.heading) || 'About Our AI Search Builder'}</h2>
          <p className="text-lg text-muted max-w-3xl mx-auto">
            {(sections?.find((s:any)=>s.key==='about')?.content_json?.body) ||
             "Our AI-powered LinkedIn Search Builder transforms natural language into precise search URLs. No more guessing at LinkedIn's complex facet system - just describe what you need, and our AI handles the technical complexity of building accurate, targeted searches."}
          </p>
          <div className="grid md:grid-cols-3 gap-8 mt-12">
            <div className="card p-6">
              <h3 className="text-xl font-semibold mb-4 text-text">Smart Facet Detection</h3>
              <p className="text-muted">
                Automatically maps locations, industries, company sizes, and keywords to LinkedIn's facet system.
              </p>
            </div>
            <div className="card p-6">
              <h3 className="text-xl font-semibold mb-4 text-text">Natural Language Processing</h3>
              <p className="text-muted">
                Understands complex queries like "SAP companies in France with 100+ employees" and converts them to precise searches.
              </p>
            </div>
            <div className="card p-6">
              <h3 className="text-xl font-semibold mb-4 text-text">Session Management</h3>
              <p className="text-muted">
                Save and manage multiple LinkedIn sessions, build search forms, and track your lead generation campaigns.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Services Section (from DB when available) */}
      <section id="services" className="py-16 bg-bg">
        <div className="container mx-auto px-6 text-center">
          <h2 className="text-3xl font-bold mb-12 text-text">{(sections?.find((s:any)=>s.key==='features')?.heading) || 'Our Features'}</h2>
          <div className="grid md:grid-cols-3 gap-8">
            {(sections?.find((s:any)=>s.key==='features')?.content_json?.items || []).map((it:any, idx:number)=> (
              <div className="card p-6" key={idx}>
                <h3 className="text-xl font-semibold mb-4 text-text">{it.title}</h3>
                <p className="text-muted">{it.body}</p>
              </div>
            ))}
            {!sections && (
              <>
                <div className="card p-6"><h3 className="text-xl font-semibold mb-4 text-text">LinkedIn Search Builder</h3><p className="text-muted">Convert natural language to precise LinkedIn search URLs with automatic facet detection, location mapping, and industry classification.</p></div>
                <div className="card p-6"><h3 className="text-xl font-semibold mb-4 text-text">Lead Hunter Forms</h3><p className="text-muted">Save and manage search configurations, track conversations, and build reusable search templates for consistent lead generation.</p></div>
                <div className="card p-6"><h3 className="text-xl font-semibold mb-4 text-text">Session Management</h3><p className="text-muted">Manage multiple LinkedIn sessions, store profile data, and maintain authenticated connections for seamless search execution.</p></div>
              </>
            )}
          </div>
          <div className="mt-12">
            <div className="card p-8 max-w-4xl mx-auto">
              <h3 className="text-2xl font-semibold mb-6 text-text">{(sections?.find((s:any)=>s.key==='how_it_works')?.heading)||'How It Works'}</h3>
              <div className="grid md:grid-cols-4 gap-6">
                {(sections?.find((s:any)=>s.key==='how_it_works')?.content_json?.steps || []).map((st:any)=> (
                  <div className="text-center" key={st.num}>
                    <div className="w-12 h-12 bg-primary text-white rounded-full flex items-center justify-center mx-auto mb-4 font-bold">{st.num}</div>
                    <h4 className="font-medium text-text mb-2">{st.title}</h4>
                    <p className="text-sm text-muted">{st.body}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing Section (from DB when available) */}
      <section id="pricing" className="py-16 bg-surface">
        <div className="container mx-auto px-6 text-center">
          <h2 className="text-3xl font-bold mb-12 text-text">Pricing Plans</h2>
          <div className="grid md:grid-cols-3 gap-8">
            {(plans || []).map((p:any, idx:number)=> (
              <div className={`card p-6 hover:shadow-md transition-shadow duration-200 ${p.badge? 'border-primary':''}`} key={idx}>
                {p.badge && <div className="badge bg-primary text-white mb-4">{p.badge}</div>}
                <h3 className="text-xl font-semibold mb-4 text-text">{p.name}</h3>
                <p className="text-4xl font-bold mb-4 text-primary">{p.price_label}</p>
                <ul className="text-muted space-y-2 mb-6">
                  {(p.features||[]).map((f:string,i:number)=>(<li key={i}>✔ {f}</li>))}
                </ul>
                <Link href="/auth/signup" className={`btn ${idx===1? 'btn-primary w-full':'btn-outline w-full'}`}>
                  {idx===1? 'Start Professional' : (idx===0? 'Get Started Free':'Contact Sales')}
                </Link>
              </div>
            ))}
            {!plans && (
              <>
                <div className="card p-6 hover:shadow-md transition-shadow duration-200"><h3 className="text-xl font-semibold mb-4 text-text">Starter</h3><p className="text-4xl font-bold mb-4 text-primary">Free</p><ul className="text-muted space-y-2 mb-6"><li>✔ 10 AI searches per day</li><li>✔ Basic facet detection</li><li>✔ 1 LinkedIn session</li><li>✔ Community support</li></ul><Link href="/auth/signup" className="btn btn-outline w-full">Get Started Free</Link></div>
                <div className="card p-6 hover:shadow-md transition-shadow duration-200 border-primary"><div className="badge bg-primary text-white mb-4">Most Popular</div><h3 className="text-xl font-semibold mb-4 text-text">Professional</h3><p className="text-4xl font-bold mb-4 text-primary">$29</p><ul className="text-muted space-y-2 mb-6"><li>✔ Unlimited AI searches</li><li>✔ Advanced facet detection</li><li>✔ 5 LinkedIn sessions</li><li>✔ Lead Hunter forms</li><li>✔ Priority support</li></ul><Link href="/auth/signup" className="btn btn-primary w-full">Start Professional</Link></div>
                <div className="card p-6 hover:shadow-md transition-shadow duration-200"><h3 className="text-xl font-semibold mb-4 text-text">Enterprise</h3><p className="text-4xl font-bold mb-4 text-primary">$99</p><ul className="text-muted space-y-2 mb-6"><li>✔ Everything in Professional</li><li>✔ Unlimited LinkedIn sessions</li><li>✔ Custom facet mapping</li><li>✔ API access</li><li>✔ Dedicated support</li></ul><Link href="/auth/signup" className="btn btn-outline w-full">Contact Sales</Link></div>
              </>
            )}
          </div>
          <div className="mt-12">
            <div className="card p-8 max-w-2xl mx-auto">
              <h3 className="text-2xl font-semibold mb-4 text-text">All Plans Include</h3>
              <div className="grid md:grid-cols-2 gap-4 text-left">
                <ul className="text-muted space-y-2">
                  {((sections?.find((s:any)=>s.key==='pricing_includes')?.content_json?.left)||['Natural language to LinkedIn URL conversion','Smart location and industry detection','Boolean keyword support']).map((v:string,i:number)=>(<li key={i}>✔ {v}</li>))}
                </ul>
                <ul className="text-muted space-y-2">
                  {((sections?.find((s:any)=>s.key==='pricing_includes')?.content_json?.right)||['Session management and storage','Search form templates','Real-time facet resolution']).map((v:string,i:number)=>(<li key={i}>✔ {v}</li>))}
                </ul>
              </div>
            </div>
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
    const res = await fetch(`${base}/api/content?slug=home`);
    const initialContent = await res.json();
    return { props: { initialContent } };
  } catch {
    return { props: { initialContent: null } };
  }
};
