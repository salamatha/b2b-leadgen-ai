"use client";
import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import DashLayout from "../../components/DashLayout";
import { useAuth } from "../../lib/auth";

type ResultItem = {
  id: string;
  title: string;
  subtitle?: string;
  description?: string;
  url?: string;
  location?: string;
  company?: string;
  image?: string;
};

export default function ResultsPage() {
  const router = useRouter();
  const { userId } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | undefined>();
  const [results, setResults] = useState<ResultItem[]>([]);
  const [searchInfo, setSearchInfo] = useState<{ title: string; url: string; root: string } | null>(null);
  const hasLoaded = useRef(false);

  const detectRoot = (url: string): string => {
    if (url.includes('/search/results/companies/')) return 'companies';
    if (url.includes('/search/results/people/')) return 'people';
    if (url.includes('/jobs/search')) return 'jobs';
    if (url.includes('/search/results/content/')) return 'posts';
    return 'unknown';
  };

  useEffect(() => {
    if (!userId) return;
    
    const threadId = typeof router?.query?.threadId === 'string' ? router.query.threadId : '';
    if (!threadId) return;

    // Prevent duplicate requests by tracking if we've already loaded for this threadId
    if (hasLoaded.current) return;
    hasLoaded.current = true;

    async function loadResults() {
      try {
        setLoading(true);
        setError(undefined);

        if (!threadId) {
          setError('No thread ID provided');
          setLoading(false);
          return;
        }

        // Fetch the saved form data
        const formRes = await fetch(`/api/hunter/get?threadId=${encodeURIComponent(threadId)}`, {
          headers: { 'x-user-id': userId || '' }
        });
        const formData = await formRes.json();

        if (!formRes.ok || !formData?.success || !formData?.form) {
          throw new Error(formData?.error || 'Failed to load form');
        }

        const form = formData.form;
        const linkedinUrl = form.url;

        if (!linkedinUrl) {
          setError('No LinkedIn URL found');
          setLoading(false);
          return;
        }

        setSearchInfo({
          title: form.title || 'Untitled Search',
          url: linkedinUrl,
          root: detectRoot(linkedinUrl)
        });

        // Fetch results from LinkedIn URL
        const resultsRes = await fetch('/api/linkedin/scrape', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-user-id': userId || ''
          },
          body: JSON.stringify({ url: linkedinUrl, threadId })
        });

        const resultsData = await resultsRes.json();

        if (!resultsRes.ok || !resultsData?.success) {
          throw new Error(resultsData?.error || 'Failed to fetch results');
        }

        setResults(Array.isArray(resultsData.results) ? resultsData.results : []);
      } catch (e: any) {
        setError(e?.message || 'Failed to load results');
      } finally {
        setLoading(false);
      }
    }

    loadResults();
  }, [userId, router?.query?.threadId]);

  return (
    <DashLayout>
      <div className="mb-6">
        <Link href="/dashboard" className="text-sm text-muted hover:text-primary mb-4 inline-block">
          ← Back to Dashboard
        </Link>
        {searchInfo && (
          <div className="mt-4">
            <h1 className="text-2xl font-serif text-text font-semibold mb-2">{searchInfo.title}</h1>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="badge">{searchInfo.root}</span>
              <a 
                href={searchInfo.url} 
                target="_blank" 
                rel="noopener noreferrer"
                className="text-sm text-primary hover:underline truncate max-w-md"
              >
                {searchInfo.url}
              </a>
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="mb-4 text-sm bg-gradient-to-r from-orange-50 to-red-50 text-orange-900 border-2 border-orange-300 rounded-lg px-6 py-4">
          <div className="font-bold text-lg mb-3">🤖 PhantomBuster-Style Automation Blocked</div>
          <div className="mb-4 text-base">LinkedIn's anti-automation system detected our PhantomBuster-style browser automation. This is a sophisticated detection system that even advanced stealth techniques struggle with.</div>
          
          <div className="bg-white rounded-lg p-4 mb-4 border border-orange-200">
            <div className="font-semibold mb-2 text-orange-800">Current Status:</div>
            <ul className="list-disc list-inside space-y-1 text-sm">
              <li>✅ Advanced stealth techniques implemented</li>
              <li>✅ Realistic user agent and browser fingerprinting</li>
              <li>✅ Human-like behavior simulation</li>
              <li>✅ Session validation and restoration</li>
              <li>❌ LinkedIn still detects automation</li>
            </ul>
          </div>

          <div className="bg-orange-100 rounded p-3 text-xs mb-4">
            <div className="font-semibold mb-1">🔬 Technical Analysis:</div>
            <div className="text-orange-800">
              LinkedIn uses advanced behavioral analysis, canvas fingerprinting, and machine learning to detect automation. 
              Even PhantomBuster-style approaches face challenges with their current detection systems.
            </div>
          </div>

          {searchInfo && (
            <div className="flex gap-3 mb-4">
              <a 
                href={searchInfo.url} 
                target="_blank" 
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-6 py-3 bg-orange-600 text-white rounded-lg hover:bg-orange-700 font-semibold shadow-lg"
              >
                <span>🔗 Open LinkedIn Search</span>
                <span>→</span>
              </a>
              <button
                onClick={() => window.location.reload()}
                className="px-6 py-3 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300 font-semibold"
              >
                🔄 Retry Automation
              </button>
            </div>
          )}
          
          <details className="mt-3">
            <summary className="cursor-pointer text-xs text-gray-600 hover:text-gray-800">Technical details</summary>
            <div className="mt-2 text-xs text-gray-500 font-mono bg-gray-100 p-2 rounded">
              {error}
            </div>
          </details>
        </div>
      )}

      {loading ? (
        <div className="card p-6 text-center">Loading results...</div>
      ) : results.length === 0 ? (
        <div className="card p-6 text-center">
          <p className="text-muted">No results found.</p>
        </div>
      ) : (
        <div>
          <div className="mb-4">
            <p className="text-sm text-muted">
              Showing {results.length} results
            </p>
          </div>
          <div className="space-y-4">
            {results.map((item, index) => (
            <div key={item.id || index} className="card p-4 hover:shadow-md transition-shadow">
              <div className="flex gap-4">
                {item.image && (
                  <img 
                    src={item.image} 
                    alt={item.title}
                    className="w-16 h-16 rounded-lg object-cover flex-shrink-0"
                  />
                )}
                <div className="flex-1 min-w-0">
                  <h3 className="font-semibold text-text mb-1">
                    {item.url ? (
                      <a href={item.url} target="_blank" rel="noopener noreferrer" className="hover:text-primary hover:underline">
                        {item.title}
                      </a>
                    ) : (
                      item.title
                    )}
                  </h3>
                  {item.subtitle && (
                    <p className="text-sm text-muted mb-1">{item.subtitle}</p>
                  )}
                  {item.description && (
                    <p className="text-sm text-text line-clamp-2">{item.description}</p>
                  )}
                  <div className="flex gap-4 mt-2 text-xs text-muted">
                    {item.location && <span>📍 {item.location}</span>}
                    {item.company && <span>🏢 {item.company}</span>}
                  </div>
                </div>
              </div>
            </div>
          ))}
          </div>
        </div>
      )}
    </DashLayout>
  );
}
