import { useState, useEffect } from "react";
import DashLayout from "../../components/DashLayout";
import LinkedInSessionManager from "../../components/LinkedInSessionManager";

export default function Settings() {
  const [userId, setUserId] = useState<string | null>(null);

  // Bootstrap a stable UUID in the browser and persist it
  useEffect(() => {
    if (typeof window === "undefined") return;
    let uid = localStorage.getItem("userId") || "";
    const v4re = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    const makeUuid = () => {
      if (typeof crypto !== 'undefined' && typeof (crypto as any).randomUUID === 'function') {
        return (crypto as any).randomUUID();
      }
      const rnd = () => Math.floor((1 + Math.random()) * 0x10000).toString(16).substring(1);
      return `${rnd()}${rnd()}-${rnd()}-4${rnd().slice(0,3)}-${((8 + Math.random()*4)|0).toString(16)}${rnd().slice(0,3)}-${rnd()}${rnd()}${rnd()}`;
    };
    if (!uid || !v4re.test(uid)) {
      uid = makeUuid();
      localStorage.setItem("userId", uid);
    }
    setUserId(uid);
  }, []);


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

  // LinkedIn API integration removed for now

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

  

  // Removed LinkedIn config load

  return (
    <DashLayout>
      <h1 className="text-2xl font-serif text-brand-900 mb-6">Settings</h1>


      <div className="space-y-6">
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

        {/* LinkedIn API section removed for now */}

        {/* LinkedIn Browser Sessions Section */}
        <section className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 w-full">
          <h2 className="text-xl font-semibold mb-4">LinkedIn Browser Sessions</h2>
          <p className="text-gray-600 mb-6">
            Create and manage browser-based LinkedIn sessions for data extraction. Each session stores profile info and browser storage for reuse.
          </p>
          
          <LinkedInSessionManager userId={userId || 'default-user'} />
          
          <div className="mt-6 p-3 bg-blue-50 rounded text-xs text-blue-700">
            <p><strong>How it works:</strong></p>
            <ul className="list-disc list-inside mt-1 space-y-1">
              <li>Click "Add New Session" to open a browser window</li>
              <li>Complete LinkedIn login in the opened browser</li>
              <li>After login, the browser state and profile info are saved</li>
              <li>Saved sessions can be reused for later tasks</li>
            </ul>
          </div>
        </section>
      </div>
    </DashLayout>
  );
}
