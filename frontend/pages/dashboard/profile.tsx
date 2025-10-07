import { useEffect, useState } from "react";
import DashLayout from "../../components/DashLayout";
import { useAuth } from "../../lib/auth";

export default function ProfilePage() {
  const { userId } = useAuth();
  const [profile, setProfile] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [oldPwd, setOldPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");

  useEffect(() => {
    if (!userId) return;
    (async () => {
      try {
        const res = await fetch('/api/auth/me', { headers: { 'x-user-id': userId } });
        const j = await res.json();
        if (res.ok) setProfile(j.user);
      } catch {}
    })();
  }, [userId]);

  const onChangePassword = async () => {
    if (!userId || !newPwd.trim()) return;
    try {
      setBusy(true); setMsg(null);
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': userId },
        body: JSON.stringify({ oldPassword: oldPwd || undefined, newPassword: newPwd })
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error || 'Failed to change password');
      setMsg('Password updated successfully');
      setOldPwd(""); setNewPwd("");
    } catch (e: any) {
      setMsg(e?.message || 'Failed to change password');
    } finally {
      setBusy(false);
    }
  };

  return (
    <DashLayout>
      <div className="max-w-xl mx-auto bg-[var(--surface)] border border-[var(--border)] rounded-lg p-6">
        <h1 className="text-xl font-semibold mb-4">My Profile</h1>
        {!profile ? (
          <div>Loading…</div>
        ) : (
          <div className="space-y-2">
            <div><span className="text-[var(--muted)]">User ID:</span> <code>{profile.id}</code></div>
            <div><span className="text-[var(--muted)]">Email:</span> {profile.email || '-'}</div>
            <div><span className="text-[var(--muted)]">Name:</span> {profile.name || '-'}</div>
          </div>
        )}

        <hr className="my-6 border-[var(--border)]" />
        <h2 className="text-lg font-medium mb-2">Change Password</h2>
        {msg && <div className="mb-3 text-sm">{msg}</div>}
        <div className="space-y-3">
          <input className="input" type="password" placeholder="Current password (optional)" value={oldPwd} onChange={e=>setOldPwd(e.target.value)} />
          <input className="input" type="password" placeholder="New password" value={newPwd} onChange={e=>setNewPwd(e.target.value)} />
          <button className="btn btn-primary" disabled={busy || !newPwd.trim()} onClick={onChangePassword}>{busy ? 'Updating…' : 'Update Password'}</button>
        </div>
      </div>
    </DashLayout>
  );
}


