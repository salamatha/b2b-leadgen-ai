"use client";
import { useEffect, useState } from "react";

type Row = {
  id: string;
  created_at: string;
  note?: string | null;
  user_id?: string | null;         // handle
  account_key?: string | null;
  display_name?: string | null;
  avatar_url?: string | null;
  headline?: string | null;
};

export default function SessionGrid() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const r = await fetch("/api/linkedin-sessions");
      const j = await r.json();
      if (j?.ok) setRows(j.rows || []);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); }, []);

  async function apply(id: string) {
    setBusy(id);
    try {
      const r = await fetch(`/api/linkedin-sessions/apply/${id}`, { method: "POST" });
      const j = await r.json();
      if (!r.ok) throw new Error(j?.error || `HTTP ${r.status}`);
      alert(`Applied. Local profile: ${j.profileDir}`);
    } catch (e:any) {
      alert(`Apply failed: ${e?.message}`);
    } finally {
      setBusy(null);
    }
  }
  async function del(id: string) {
    if (!confirm("Delete this session?")) return;
    setBusy(id);
    try {
      const r = await fetch(`/api/linkedin-sessions/${id}`, { method: "DELETE" });
      const j = await r.json();
      if (!r.ok) throw new Error(j?.error || `HTTP ${r.status}`);
      setRows(prev => prev.filter(x => x.id !== id));
    } catch (e:any) {
      alert(`Delete failed: ${e?.message}`);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:12 }}>
        <h2 style={{ fontSize:18, fontWeight:700, margin:0 }}>LinkedIn Sessions</h2>
      </div>
      <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill, minmax(260px,1fr))", gap:16 }}>
        {rows.map(r => (
          <div key={r.id} style={{ border:"1px solid #eee", borderRadius:12, padding:14, display:"flex", flexDirection:"column", gap:10 }}>
            <div style={{ display:"flex", gap:12, alignItems:"center" }}>
              {r.avatar_url ? (
                <img src={r.avatar_url} alt={r.display_name || r.user_id || "avatar"} style={{ width:52, height:52, borderRadius:"50%", objectFit:"cover" }} />
              ) : (
                <div style={{ width:52, height:52, borderRadius:"50%", background:"#ddd", display:"flex", alignItems:"center", justifyContent:"center", fontWeight:700 }}>
                  {(r.display_name || r.user_id || "?").slice(0,2).toUpperCase()}
                </div>
              )}
              <div style={{ minWidth:0 }}>
                <div style={{ fontWeight:700, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>
                  {r.display_name || r.user_id || "(unknown)"}
                </div>
                <div style={{ color:"#666", fontSize:12, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>
                  @{r.user_id || "unknown"}
                </div>
              </div>
            </div>
            {r.headline && (
              <div style={{ color:"#444", fontSize:13, minHeight:32 }}>{r.headline}</div>
            )}
            <div style={{ color:"#888", fontSize:12 }}>
              {new Date(r.created_at).toLocaleString()} {r.note ? `— ${r.note}` : ""}
            </div>
            <div style={{ display:"flex", gap:8, marginTop:6 }}>
              <button onClick={() => apply(r.id)} disabled={!!busy} style={{ padding:"6px 10px" }}>
                {busy === r.id ? "Applying..." : "Apply"}
              </button>
              <button onClick={() => del(r.id)} disabled={!!busy} style={{ padding:"6px 10px", marginLeft:"auto", background:"#fff0f0", border:"1px solid #f3c2c2" }}>
                {busy === r.id ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
