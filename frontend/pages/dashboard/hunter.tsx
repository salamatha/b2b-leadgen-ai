"use client";
import { useEffect, useState } from "react";
import DashLayout from "../../components/DashLayout";
import { getSessionId } from "../../lib/session";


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
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [currentMessage, setCurrentMessage] = useState("");
  const [threadId, setThreadId] = useState("");
  const [lastUserText, setLastUserText] = useState("");
  useEffect(() => {
    const key = "lh_thread_id";
    let t = localStorage.getItem(key);
    if (!t) {
      t = Math.random().toString(36).slice(2, 10);
      localStorage.setItem(key, t);
    }
    setThreadId(t);
  }, []);
  const [userId, setUserId] = useState<string>("");

  // SSR-safe localStorage
  useEffect(() => {
    if (typeof window !== "undefined") {
      const k = "lh_user_id";
      let v = window.localStorage.getItem(k);
      if (!v) {
        v = Math.random().toString(36).slice(2, 10);
        window.localStorage.setItem(k, v);
      }
      setUserId(v!);
    }
  }, []);

  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [missing, setMissing] = useState<string[]>([]);
  const [teachUrl, setTeachUrl] = useState("");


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
      // Call LinkedIn build API
      const response = await fetch('/api/linkedin/build', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text: displayedText, sessionId: getSessionId() }),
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

      <div className="card p-6 max-w-7xl">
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
                className="input flex-1 min-w-[380px]"
                disabled={busy}
              />
              <button onClick={() => sendUserMessage(currentMessage)} disabled={busy || !currentMessage.trim()} className="btn">
                {busy ? "Thinking..." : "Send"}
              </button>
            </div>
          </div>

          {msg && <div className={`text-sm ${/fail|error/i.test(msg) ? "text-red-600" : "text-green-600"}`}>{msg}</div>}

          {missing.length > 0 && (
            <div className="mt-4 border border-amber-300 bg-amber-50 text-amber-900 rounded-lg p-3 text-sm">
              We’re learning new codes: [{missing.join(', ')}]. Paste a LinkedIn URL that contains this filter to teach me (or try again later).
              <div className="flex gap-2 mt-2">
                <input
                  type="text"
                  className="input flex-1"
                  placeholder="Paste LinkedIn URL with the missing filter(s)"
                  value={teachUrl}
                  onChange={(e) => setTeachUrl(e.target.value)}
                />
                <button className="btn" onClick={teachMissing} disabled={busy || !teachUrl.trim()}>
                  Teach
                </button>
              </div>
            </div>
          )}

        </div>
      </div>
    </DashLayout>
  );
}
