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
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-serif text-brand-900">Dashboard</h1>
        <Link href="/dashboard/hunter" className="btn">New Lead Hunter</Link>
      </div>

      {error && (
        <div className="mb-4 text-sm bg-red-50 text-red-700 border border-red-200 rounded px-4 py-3">{error}</div>
      )}

      {loading ? (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">Loading…</div>
      ) : forms.length === 0 ? (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 text-center">
          <p className="text-gray-600">No saved Lead Hunter forms yet.</p>
        </div>
      ) : (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 text-gray-700">
                <tr>
                  <th className="text-left px-4 py-2">Title</th>
                  <th className="text-left px-4 py-2">Session</th>
                  <th className="text-left px-4 py-2">Designations</th>
                  <th className="text-left px-4 py-2">URL</th>
                  <th className="text-left px-4 py-2">Updated</th>
                  <th className="text-right px-4 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {forms.map(f => (
                  <tr key={f.id} className="border-t border-gray-200">
                    <td className="px-4 py-2 align-top">
                      <div className="font-medium text-gray-900 truncate max-w-xs" title={f.title || ''}>{f.title || '(untitled)'}</div>
                      <div className="text-xs text-gray-500">thread: {f.thread_id}</div>
                    </td>
                    <td className="px-4 py-2 align-top">
                      <div className="truncate max-w-[12rem]" title={f.selected_session_id || ''}>{f.selected_session_id || '-'}</div>
                    </td>
                    <td className="px-4 py-2 align-top">
                      <div className="truncate max-w-[16rem]" title={f.designation_titles || ''}>{f.designation_titles || '-'}</div>
                    </td>
                    <td className="px-4 py-2 align-top">
                      <div className="flex items-center gap-2">
                        <div className="truncate max-w-[16rem]" title={f.url || ''}>{f.url || '-'}</div>
                        {f.url && (
                          <button className="btn btn-secondary px-2 py-1" title="Open URL" onClick={() => window.open(f.url!, '_blank')}>↗</button>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-2 align-top">{formatDate(f.updated_at || f.created_at)}</td>
                    <td className="px-4 py-2 align-top text-right">
                      <Link href={`/dashboard/hunter?threadId=${encodeURIComponent(f.thread_id)}`} className="btn btn-secondary">Edit</Link>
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
