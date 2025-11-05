"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import DashLayout from "../../components/DashLayout";
import { getSessionId } from "../../lib/session";
import { useAuth } from "../../lib/auth";


type AssistantMeta = {
  stage: "plan" | "built";
  vertical: "people" | "companies" | "jobs" | "posts";
  plan?: any;
  url?: string;
  facets?: { applied?: Record<string, any>; skipped?: Record<string, any> };
  suggestions?: string[];
  note?: string;
};

type ChatMessage = { role: "user" | "assistant"; content: string; meta?: AssistantMeta };

/** Very small Markdown renderer for [text](url) and line breaks */
function ChatBubbleText({ text }: { text: string }) {
  const parts: (string | { label: string; href: string })[] = [];
  const re = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    parts.push({ label: m[1], href: m[2] });
    last = re.lastIndex;
  }
  if (last < text.length) parts.push(text.slice(last));
  return (
    <div className="whitespace-pre-wrap break-words">
      {parts.map((p, i) =>
        typeof p === "string" ? (
          <span key={i}>{p}</span>
        ) : (
          <a key={i} className="text-blue-600 hover:underline" href={p.href} target="_blank" rel="noreferrer">
            {p.label}
          </a>
        )
      )}
    </div>
  );
}

export default function LeadHunter() {
  const router = useRouter();
  const { userId } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [currentMessage, setCurrentMessage] = useState("");
  const [threadId, setThreadId] = useState("");
  const [lastUserText, setLastUserText] = useState("");
  const [sessions, setSessions] = useState<any[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string>("");
  const [currentUrl, setCurrentUrl] = useState<string>("");
  const [originalUrl, setOriginalUrl] = useState<string>("");
  const [formTitle, setFormTitle] = useState<string>("");
  const [designationTitles, setDesignationTitles] = useState<string>("");
  useEffect(() => {
    const key = "lh_thread_id";
    let t = localStorage.getItem(key);
    if (!t) {
      t = Math.random().toString(36).slice(2, 10);
      localStorage.setItem(key, t);
    }
    setThreadId(t);
  }, []);
  // Remove the old userId state and localStorage logic - now using authenticated userId

  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [missing, setMissing] = useState<string[]>([]);
  const [teachUrl, setTeachUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [saveMsgTone, setSaveMsgTone] = useState<'ok'|'warn'|'error'>('ok');

  // Removed getUid() function - now using authenticated userId from useAuth()

  useEffect(() => {
    if (!userId) return; // Wait for authenticated user
    
    async function loadSessions() {
      try {
        const res = await fetch('/api/linkedin/sessions', { headers: { 'x-user-id': userId || '' } });
        if (res.ok) {
          const j = await res.json();
          setSessions(Array.isArray(j.sessions) ? j.sessions : []);
          const saved = localStorage.getItem('selectedLinkedInSessionId') || '';
          if (saved) setSelectedSessionId(saved);
        }
      } catch {}
    }
    loadSessions();
  }, [userId]);

  // Load saved form if threadId is present in query
  useEffect(() => {
    if (!userId) return; // Wait for authenticated user
    const qThread = typeof router?.query?.threadId === 'string' ? router.query.threadId : '';
    if (!qThread) return;
    (async () => {
      try {
        const res = await fetch(`/api/hunter/get?threadId=${encodeURIComponent(qThread)}`, { headers: { 'x-user-id': userId || '' } });
        const j = await res.json();
        if (!res.ok || !j?.success || !j?.form) return;
        const f = j.form;
        // Hydrate form
        setThreadId(f.thread_id || qThread);
        setFormTitle(f.title || "");
        setSelectedSessionId(f.selected_session_id || "");
        setDesignationTitles(f.designation_titles || "");
        setCurrentUrl(f.url || "");
        setOriginalUrl(f.url || "");
        if (Array.isArray(f.conversation)) {
          setMessages(f.conversation);
        }
        setSaveMsg(null);
      } catch {}
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, router?.query?.threadId]);

  function onSelectSession(id: string) {
    setSelectedSessionId(id);
    if (typeof window !== 'undefined') localStorage.setItem('selectedLinkedInSessionId', id);
  }

  function parseUrlFromContent(txt: string): string | null {
    const mLine = txt.match(/LinkedIn URL\s*→\s*(https?:\/\/[^\s]+)/i);
    if (mLine) return mLine[1];
    const mAny = txt.match(/https?:\/\/\S+/);
    return mAny ? mAny[0] : null;
  }


  /** Send user text to LinkedIn builder → render response */
  async function sendUserMessage(text: string, silent = false) {
    const displayedText = (text || "").trim();
    if (!displayedText) return;

    const next = silent ? [...messages] : [...messages, { role: "user" as const, content: displayedText }];
    if (!silent) {
      setMessages(next);
      setCurrentMessage("");
    }
    setBusy(true);
    setMsg(null);
    setLastUserText(displayedText);

    try {
      // Prepare conversation history for the API
      const conversationHistory = messages.map(m => ({
        role: m.role,
        content: m.content
      }));

      // Call LinkedIn build API
      const response = await fetch('/api/linkedin/build', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ 
          text: displayedText, 
          sessionId: getSessionId(),
          conversationHistory: conversationHistory 
        }),
      });

      const data = await response.json();

      if (data?.error) throw new Error(data.error || 'API call failed');

      setMessages((m) => [
        ...(silent ? m : next),
        {
          role: "assistant",
          content: String(data?.content || "(no response)"),
          meta: {
            stage: "plan",
            vertical: "people",
          },
        },
      ]);

      setMissing(Array.isArray(data?.missing) ? data.missing : []);

      const found = parseUrlFromContent(String(data?.content || ""));
      if (found) {
        setOriginalUrl(found);
        setCurrentUrl(found);
      }
    } catch (e: any) {
      setMsg(e?.message || "Build failed");
    } finally {
      setBusy(false);
    }
  }

  async function teachMissing() {
    const url = (teachUrl || "").trim();
    if (!url || missing.length === 0) return;
    setBusy(true);
    setMsg(null);
    try {
      // Heuristic: assume placeholders are locations; map name from placeholder
      const pairs = missing.map((ph) => {
        const base = ph.replace(/_ID$/, '').replace(/_/g, ' ').toLowerCase();
        const name = base.replace(/\b\w/g, (c) => c.toUpperCase());
        return { kind: 'location', name };
      });
      await fetch('/api/linkedin/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, pairs }),
      });
      // Re-run build with last user text
      await sendUserMessage(lastUserText, true);
      setTeachUrl("");
    } catch (e: any) {
      setMsg(e?.message || 'Ingest failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <DashLayout>
      <h1 className="text-3xl font-serif text-brand-900 mb-6">GPT-5 Thinking Assistant</h1>

      <div className="card p-4 md:p-6 w-full">
        {saveMsg && (
          <div className={`mb-4 text-sm ${saveMsgTone==='ok'?'text-green-700':saveMsgTone==='warn'?'text-amber-700':'text-red-700'}`}>{saveMsg}</div>
        )}
        <div className="grid gap-6">

          {/* Chat UI */}
          <div>
            <label className="block text-sm font-medium mb-2">GPT-5 Thinking</label>
            <div className="border border-gray-200 rounded-xl p-5 bg-white shadow-sm max-h-[32rem] overflow-y-auto">
              {messages.map((m, i) => (
                <div key={i} className={`mb-4 ${m.role === "user" ? "text-right" : "text-left"}`}>
                  <div
                    className={`inline-block px-4 py-3 rounded-xl whitespace-pre-wrap break-words shadow ${
                      m.role === "user"
                        ? "bg-blue-600 text-white"
                        : "bg-emerald-50 text-emerald-900 border border-emerald-200"
                    } max-w-2xl lg:max-w-3xl`}
                  >
                    <ChatBubbleText text={m.content} />
                  </div>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2 mt-4">
              <input
                type="text"
                value={currentMessage}
                onChange={(e) => setCurrentMessage(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") sendUserMessage(currentMessage);
                }}
                placeholder="Ask me anything you'd like to think about..."
                className="input flex-1 min-w-0 sm:min-w-[280px]"
                disabled={busy}
              />
              <button onClick={() => sendUserMessage(currentMessage)} disabled={busy || !currentMessage.trim()} className="btn">
                {busy ? "Thinking..." : "Send"}
              </button>
            </div>
          </div>

          {msg && <div className={`text-sm ${/fail|error/i.test(msg) ? "text-red-600" : "text-green-600"}`}>{msg}</div>}

          {/* teach-me hidden */}

          <div className="mt-4 grid gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Title<span className="text-red-600"> *</span></label>
              <input
                type="text"
                className="input w-full"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="e.g., SAP Companies in France (IT Services, 100+)"
              />
              <p className="text-xs text-gray-500 mt-1">A name for this saved search.</p>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">LinkedIn Session</label>
              <select className="input w-full" value={selectedSessionId} onChange={(e) => onSelectSession(e.target.value)}>
                <option value="">Select a session…</option>
                {sessions.map((s) => (
                  <option key={s.id} value={s.id}>{s?.profile_data?.fullName || s.session_name || s.id}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Designation titles (comma-separated)</label>
              <input
                type="text"
                className="input w-full"
                value={designationTitles}
                onChange={(e) => setDesignationTitles(e.target.value)}
                placeholder="e.g., CEO, CTO, VP Engineering"
              />
              <p className="text-xs text-gray-500 mt-1">Add multiple titles separated by commas.</p>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">LinkedIn URL</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  className="input w-full"
                  value={currentUrl}
                  onChange={(e) => setCurrentUrl(e.target.value)}
                  placeholder="The composed LinkedIn URL will appear here"
                />
                <button
                  type="button"
                  className="btn btn-secondary shrink-0"
                  title="Open URL in new tab"
                  onClick={() => { if (currentUrl) window.open(currentUrl, '_blank'); }}
                  disabled={!currentUrl}
                >
                  ↗
                </button>
              </div>
              <div className="flex gap-2 mt-2">
                <button className="btn btn-secondary" onClick={() => { setMessages([]); setCurrentMessage(""); setCurrentUrl(""); setOriginalUrl(""); setMissing([]); setSaveMsg('Session cleared. Start a new one.'); setSaveMsgTone('warn'); }}>
                  Reset
                </button>
                <button className="btn" disabled={!currentUrl || !selectedSessionId || !formTitle.trim() || saving} onClick={async () => {
                  if (!currentUrl) return;
                  if (!selectedSessionId) { setSaveMsg('Select a LinkedIn Session.'); setSaveMsgTone('error'); return; }
                  if (!formTitle.trim()) { setSaveMsg('Title is required.'); setSaveMsgTone('error'); return; }
                  if (typeof window !== 'undefined') { localStorage.setItem('hunter_last_url', currentUrl || ''); localStorage.setItem('hunter_designations', designationTitles || ''); }
                  try {
                    setSaving(true); setSaveMsg(null);
                    const r = await fetch('/api/hunter/save', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json', 'x-user-id': (typeof window !== 'undefined' ? (localStorage.getItem('userId')||'') : '') },
                      body: JSON.stringify({ threadId, selectedSessionId, designationTitles, currentUrl, title: formTitle.trim(), messages })
                    });
                    const j = await r.json();
                    if (!r.ok || !j?.success) throw new Error(j?.error || 'Save failed');
                    
                    // Check if we're in edit mode (came from dashboard)
                    const isEditMode = typeof router?.query?.threadId === 'string' && router.query.threadId;
                    
                    if (isEditMode) {
                      // Redirect to dashboard if editing
                      setSaveMsg('Saved successfully. Redirecting to dashboard…'); setSaveMsgTone('ok');
                      setTimeout(() => {
                        router.push('/dashboard');
                      }, 1000);
                    } else {
                      // Clear form if creating new
                      setSaveMsg('Saved successfully. Starting a new session…'); setSaveMsgTone('ok');
                      const newThread = Math.random().toString(36).slice(2, 10);
                      localStorage.setItem('lh_thread_id', newThread);
                      setThreadId(newThread);
                      setMessages([]); setCurrentMessage(""); setOriginalUrl(""); setCurrentUrl(""); setFormTitle("");
                    }
                  } catch (e:any) { setSaveMsg(e?.message||'Save failed'); setSaveMsgTone('error'); }
                  finally { setSaving(false); }
                }}>Save</button>
                <button className="btn" disabled={!currentUrl || !selectedSessionId || !formTitle.trim() || saving} onClick={async () => {
                  if (!currentUrl) return;
                  if (!selectedSessionId) { setSaveMsg('Select a LinkedIn Session.'); setSaveMsgTone('error'); return; }
                  if (!formTitle.trim()) { setSaveMsg('Title is required.'); setSaveMsgTone('error'); return; }
                  if (typeof window !== 'undefined') { localStorage.setItem('hunter_last_url', currentUrl); localStorage.setItem('hunter_designations', designationTitles || ''); }
                  try {
                    setSaving(true); setSaveMsg(null);
                    const r = await fetch('/api/hunter/save', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json', 'x-user-id': (typeof window !== 'undefined' ? (localStorage.getItem('userId')||'') : '') },
                      body: JSON.stringify({ threadId, selectedSessionId, designationTitles, currentUrl, title: formTitle.trim(), messages })
                    });
                    const j = await r.json();
                    if (!r.ok || !j?.success) throw new Error(j?.error || 'Save failed');
                    setSaveMsg('Saved successfully.'); setSaveMsgTone('ok');
                  } catch (e:any) { setSaveMsg(e?.message||'Save failed'); setSaveMsgTone('error'); }
                  finally { setSaving(false); }
                }}>Save & Continue</button>
              </div>
            </div>
          </div>


        </div>
      </div>
    </DashLayout>
  );
}
