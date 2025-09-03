import { useState } from "react";
import DashLayout from "../../components/DashLayout";
import SessionManager from "../../components/SessionManager";
import SessionGrid from "../../components/SessionGrid";

export default function Settings() {
  const userId =
    typeof window !== "undefined" ? localStorage.getItem("userId") : null;

  const [selectedSessionId, setSelectedSessionId] = useState("");

  const [smtp, setSmtp] = useState({
    host: "",
    port: 587,
    username: "",
    password: "",
    from_email: "",
    from_name: "",
  });
  const [savingSmtp, setSavingSmtp] = useState(false);
  const [testingSmtp, setTestingSmtp] = useState(false);
  const [smtpMsg, setSmtpMsg] = useState<string | null>(null);

  const saveSmtp = async () => {
    if (!userId) return;
    setSavingSmtp(true);
    setSmtpMsg(null);
    try {
      const res = await fetch(`/api/smtp/save`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, ...smtp }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Save failed");
      setSmtpMsg("SMTP saved.");
    } catch (e: any) {
      setSmtpMsg(e.message);
    } finally {
      setSavingSmtp(false);
    }
  };

  const testSmtp = async () => {
    if (!userId) return;
    setTestingSmtp(true);
    setSmtpMsg(null);
    try {
      const res = await fetch(`/api/smtp/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, to: smtp.from_email || "you@example.com" }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Test failed");
      setSmtpMsg("Test email sent.");
    } catch (e: any) {
      setSmtpMsg(e.message);
    } finally {
      setTestingSmtp(false);
    }
  };

  return (
    <DashLayout>
      <h1 className="text-2xl font-serif text-brand-900 mb-6">Settings</h1>

      {/* LinkedIn Session Management */}
      {userId && (
        <section className="card p-5 mb-6">
          <h2 className="text-lg font-semibold mb-4">LinkedIn Session Management</h2>
          <SessionManager
            userId={userId}
            selectedSessionId={selectedSessionId}
            onSessionSelect={setSelectedSessionId}
          />
        </section>
      )}

      {/* LinkedIn Sessions Grid */}
      {userId && (
        <section className="card p-5 mb-6">
          <SessionGrid />
        </section>
      )}

      <div className="grid md:grid-cols-2 gap-6">
        {/* SMTP */}
        <section className="card p-5">
          <h2 className="text-lg font-semibold mb-2">Email (SMTP)</h2>
          <div className="grid grid-cols-2 gap-3">
            <input className="input" placeholder="SMTP Host"
              value={smtp.host} onChange={(e) => setSmtp({ ...smtp, host: e.target.value })} />
            <input className="input" placeholder="Port" type="number"
              value={smtp.port} onChange={(e) => setSmtp({ ...smtp, port: Number(e.target.value) || 0 })} />
            <input className="input" placeholder="Username"
              value={smtp.username} onChange={(e) => setSmtp({ ...smtp, username: e.target.value })} />
            <input className="input" placeholder="Password" type="password"
              value={smtp.password} onChange={(e) => setSmtp({ ...smtp, password: e.target.value })} />
            <input className="input col-span-2" placeholder="From Email"
              value={smtp.from_email} onChange={(e) => setSmtp({ ...smtp, from_email: e.target.value })} />
            <input className="input col-span-2" placeholder="From Name"
              value={smtp.from_name} onChange={(e) => setSmtp({ ...smtp, from_name: e.target.value })} />
          </div>
          <div className="flex items-center gap-3 mt-4">
            <button className="btn btn-secondary" onClick={saveSmtp} disabled={savingSmtp}>
              {savingSmtp ? "Saving..." : "Save"}
            </button>
            <button className="btn" onClick={testSmtp} disabled={testingSmtp}>
              {testingSmtp ? "Testing..." : "Send test email"}
            </button>
          </div>
          {smtpMsg && <p className="text-sm mt-3">{smtpMsg}</p>}
        </section>
      </div>
    </DashLayout>
  );
}
