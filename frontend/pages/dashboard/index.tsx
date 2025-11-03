"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import DashLayout from "../../components/DashLayout";
import { useAuth } from "../../lib/auth";

type HunterForm = {
  id: string;
  user_id: string;
  thread_id: string;
  title?: string;
  selected_session_id?: string;
  designation_titles?: string;
  url?: string;
  created_at?: string;
  updated_at?: string;
};

function formatDate(d?: string) {
  if (!d) return "";
  try {
    return new Date(d).toLocaleString();
  } catch { return d; }
}

export default function DashboardIndex() {
  const { userId } = useAuth();
  const [forms, setForms] = useState<HunterForm[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string|undefined>();

  // Removed getUid() function - now using authenticated userId from useAuth()

  useEffect(() => {
    if (!userId) return; // Wait for authenticated user
    
    async function load() {
      try {
        setLoading(true); setError(undefined);
        const res = await fetch('/api/hunter/list', { headers: { 'x-user-id': userId || '' } });
        const j = await res.json();
        if (!res.ok || !j?.success) throw new Error(j?.error || 'Failed to load');
        setForms(Array.isArray(j.forms) ? j.forms : []);
      } catch (e:any) { setError(e?.message || 'Load failed'); }
      finally { setLoading(false); }
    }
    load();
  }, [userId]);

  return (
    <DashLayout>
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
        <h1 className="text-2xl font-serif text-text font-semibold">Dashboard</h1>
        <Link href="/dashboard/hunter" className="btn btn-primary whitespace-nowrap">New Lead Hunter</Link>
      </div>

      {error && (
        <div className="mb-4 text-sm bg-red-50 text-red-700 border border-red-200 rounded-lg px-4 py-3">{error}</div>
      )}

      {loading ? (
        <div className="card p-6">Loading…</div>
      ) : forms.length === 0 ? (
        <div className="card p-6 text-center">
          <p className="text-muted">No saved Lead Hunter forms yet.</p>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="table w-full">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Designations</th>
                  <th>URL</th>
                  <th>Updated</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {forms.map(f => (
                  <tr key={f.id}>
                    <td>
                      <Link href={`/dashboard/results?threadId=${encodeURIComponent(f.thread_id)}`} className="font-medium text-primary hover:underline truncate max-w-xs block" title={f.title || ''}>
                        {f.title || '(untitled)'}
                      </Link>
                      <div className="text-xs text-muted">thread: {f.thread_id}</div>
                    </td>
                    <td>
                      <div className="truncate max-w-[20rem]" title={f.designation_titles || ''}>{f.designation_titles || '-'}</div>
                    </td>
                    <td>
                      <div className="flex items-center gap-2">
                        <div className="truncate max-w-[16rem]" title={f.url || ''}>{f.url || '-'}</div>
                        {f.url && (
                          <button className="btn btn-outline px-2 py-1" title="Open URL" onClick={() => window.open(f.url!, '_blank')}>↗</button>
                        )}
                      </div>
                    </td>
                    <td>{formatDate(f.updated_at || f.created_at)}</td>
                    <td className="text-right">
                      <Link href={`/dashboard/hunter?threadId=${encodeURIComponent(f.thread_id)}`} className="btn btn-outline">Edit</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </DashLayout>
  );
}
