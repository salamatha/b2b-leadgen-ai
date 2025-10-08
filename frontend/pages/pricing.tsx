import Link from "next/link";
import { useEffect, useState } from "react";
import type { GetServerSideProps } from "next";

type ContentProps = { initialContent?: any|null };

export default function Pricing({ initialContent }: ContentProps) {
  const [hero, setHero] = useState<{ title: string; subtitle: string } | null>(initialContent?.hero || null);
  const [plans, setPlans] = useState<any[] | null>(initialContent?.pricing?.plans || null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (initialContent?.ok) return;
        const r = await fetch('/api/content?slug=pricing');
        const j = await r.json();
        if (alive && j?.ok) {
          if (j?.hero) setHero({ title: j.hero.title || '', subtitle: j.hero.subtitle || '' });
          if (j?.pricing?.plans) setPlans(j.pricing.plans);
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
          <h1 className="text-5xl font-bold mb-6">{hero?.title || 'Simple, Transparent Pricing'}</h1>
          <p className="text-lg mb-8 max-w-3xl mx-auto">{hero?.subtitle || 'Choose the plan that fits your LinkedIn search needs. All plans include our core AI-powered search builder with no hidden fees.'}</p>
        </div>
      </section>

      {/* Pricing Cards */}
      <section className="py-16 bg-surface">
        <div className="container mx-auto px-6">
          <div className="grid md:grid-cols-3 gap-8 max-w-6xl mx-auto">
            {(plans || []).map((p:any, idx:number)=> (
              <div className={`card p-8 text-center ${p.badge? 'border-primary relative':''}`} key={idx}>
                {p.badge && <div className="badge bg-primary text-white absolute -top-3 left-1/2 transform -translate-x-1/2 px-4 py-1">{p.badge}</div>}
                <h3 className="text-2xl font-semibold mb-4 text-text">{p.name}</h3>
                <div className="mb-6">
                  <span className="text-5xl font-bold text-primary">{p.price_label}</span>
                </div>
                <ul className="text-muted space-y-3 mb-8">
                  {(p.features||[]).map((f:string,i:number)=> (
                    <li className="flex items-center gap-2" key={i}><span className="text-success">✓</span><span>{f}</span></li>
                  ))}
                </ul>
                <Link href="/auth/signup" className={`btn ${idx===1? 'btn-primary':'btn-outline'} w-full`}>
                  {idx===1? 'Start Professional' : (idx===0? 'Get Started Free':'Contact Sales')}
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features Comparison */}
      <section className="py-16 bg-bg">
        <div className="container mx-auto px-6">
          <h2 className="text-3xl font-bold mb-12 text-center text-text">Feature Comparison</h2>
          <div className="max-w-4xl mx-auto">
            <div className="card overflow-hidden">
              <table className="w-full">
                <thead>
                  <tr className="bg-surface2">
                    <th className="text-left p-4 font-semibold text-text">Feature</th>
                    <th className="text-center p-4 font-semibold text-text">Starter</th>
                    <th className="text-center p-4 font-semibold text-text">Professional</th>
                    <th className="text-center p-4 font-semibold text-text">Enterprise</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-border">
                    <td className="p-4 text-text">AI searches per day</td>
                    <td className="p-4 text-center text-muted">10</td>
                    <td className="p-4 text-center text-success">Unlimited</td>
                    <td className="p-4 text-center text-success">Unlimited</td>
                  </tr>
                  <tr className="border-b border-border">
                    <td className="p-4 text-text">LinkedIn sessions</td>
                    <td className="p-4 text-center text-muted">1</td>
                    <td className="p-4 text-center text-muted">5</td>
                    <td className="p-4 text-center text-success">Unlimited</td>
                  </tr>
                  <tr className="border-b border-border">
                    <td className="p-4 text-text">Facet detection</td>
                    <td className="p-4 text-center text-muted">Basic</td>
                    <td className="p-4 text-center text-success">Advanced</td>
                    <td className="p-4 text-center text-success">Advanced + Custom</td>
                  </tr>
                  <tr className="border-b border-border">
                    <td className="p-4 text-text">Boolean logic</td>
                    <td className="p-4 text-center text-muted">Basic</td>
                    <td className="p-4 text-center text-success">Full support</td>
                    <td className="p-4 text-center text-success">Full support</td>
                  </tr>
                  <tr className="border-b border-border">
                    <td className="p-4 text-text">Lead Hunter forms</td>
                    <td className="p-4 text-center text-muted">Limited</td>
                    <td className="p-4 text-center text-success">Unlimited</td>
                    <td className="p-4 text-center text-success">Unlimited</td>
                  </tr>
                  <tr className="border-b border-border">
                    <td className="p-4 text-text">API access</td>
                    <td className="p-4 text-center text-muted">-</td>
                    <td className="p-4 text-center text-muted">-</td>
                    <td className="p-4 text-center text-success">✓</td>
                  </tr>
                  <tr>
                    <td className="p-4 text-text">Support</td>
                    <td className="p-4 text-center text-muted">Community</td>
                    <td className="p-4 text-center text-success">Priority</td>
                    <td className="p-4 text-center text-success">Dedicated</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section className="py-16 bg-surface">
        <div className="container mx-auto px-6">
          <h2 className="text-3xl font-bold mb-12 text-center text-text">Frequently Asked Questions</h2>
          <div className="max-w-3xl mx-auto space-y-6">
            
            <div className="card p-6">
              <h3 className="text-lg font-semibold mb-3 text-text">What is an AI search?</h3>
              <p className="text-muted">
                An AI search is when you describe what you're looking for in natural language (like "SAP companies in France with 100+ employees"), 
                and our AI converts it into a precise LinkedIn search URL with the correct facets and parameters.
              </p>
            </div>

            <div className="card p-6">
              <h3 className="text-lg font-semibold mb-3 text-text">Do I need a LinkedIn account?</h3>
              <p className="text-muted">
                Yes, you need an active LinkedIn account to use our service. Our tool helps you build better LinkedIn searches, 
                but you'll still need to be logged into LinkedIn to execute them.
              </p>
            </div>

            <div className="card p-6">
              <h3 className="text-lg font-semibold mb-3 text-text">Can I cancel anytime?</h3>
              <p className="text-muted">
                Yes, you can cancel your subscription at any time. There are no long-term contracts or cancellation fees. 
                You'll continue to have access until the end of your current billing period.
              </p>
            </div>

            <div className="card p-6">
              <h3 className="text-lg font-semibold mb-3 text-text">Is there a free trial?</h3>
              <p className="text-muted">
                Yes! Our Starter plan is completely free and includes 10 AI searches per day. You can upgrade to Professional 
                or Enterprise at any time to unlock more features and higher limits.
              </p>
            </div>

            <div className="card p-6">
              <h3 className="text-lg font-semibold mb-3 text-text">What payment methods do you accept?</h3>
              <p className="text-muted">
                We accept all major credit cards (Visa, MasterCard, American Express) and PayPal. All payments are processed 
                securely through Stripe.
              </p>
            </div>

            <div className="card p-6">
              <h3 className="text-lg font-semibold mb-3 text-text">Do you offer refunds?</h3>
              <p className="text-muted">
                We offer a 30-day money-back guarantee for all paid plans. If you're not satisfied with our service, 
                contact us within 30 days for a full refund.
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
            Join thousands of professionals who are already using AI to find better prospects faster and more accurately.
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
    const res = await fetch(`${base}/api/content?slug=pricing`);
    const initialContent = await res.json();
    return { props: { initialContent } };
  } catch {
    return { props: { initialContent: null } };
  }
};
