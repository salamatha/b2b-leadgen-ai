import { useState, useEffect } from "react";
import DashLayout from "../../components/DashLayout";

export default function Settings() {
  const userId =
    typeof window !== "undefined" ? localStorage.getItem("userId") : null;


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

  const [linkedin, setLinkedin] = useState({
    api_enabled: false,
    access_token: "",
    api_base: "https://api.linkedin.com/rest",
    api_version: "202507",
  });
  const [savingLinkedin, setSavingLinkedin] = useState(false);
  const [testingLinkedin, setTestingLinkedin] = useState(false);
  const [linkedinMsg, setLinkedinMsg] = useState<string | null>(null);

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

  const saveLinkedin = async () => {
    if (!userId) return;
    setSavingLinkedin(true);
    setLinkedinMsg(null);
    try {
      const res = await fetch(`/api/linkedin/save-config`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, ...linkedin }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Save failed");
      setLinkedinMsg("LinkedIn configuration saved.");
    } catch (e: any) {
      setLinkedinMsg(e.message);
    } finally {
      setSavingLinkedin(false);
    }
  };

  const testLinkedin = async () => {
    if (!userId) return;
    setTestingLinkedin(true);
    setLinkedinMsg(null);
    try {
      const res = await fetch(`/api/linkedin/test-connection`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Test failed");
      setLinkedinMsg("LinkedIn connection test successful.");
    } catch (e: any) {
      setLinkedinMsg(e.message);
    } finally {
      setTestingLinkedin(false);
    }
  };

  // Load existing configurations on component mount
  useEffect(() => {
    if (!userId) return;

    const loadConfigurations = async () => {
      try {
        // Load LinkedIn configuration
        const linkedinRes = await fetch(`/api/linkedin/get-config?userId=${userId}`);
        if (linkedinRes.ok) {
          const linkedinConfig = await linkedinRes.json();
          if (linkedinConfig.success) {
            setLinkedin(linkedinConfig.config);
          }
        }
      } catch (error) {
        console.warn("Failed to load configurations:", error);
      }
    };

    loadConfigurations();
  }, [userId]);

  return (
    <DashLayout>
      <h1 className="text-2xl font-serif text-brand-900 mb-6">Settings</h1>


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

        {/* LinkedIn API */}
        <section className="card p-5">
          <h2 className="text-lg font-semibold mb-2">LinkedIn API</h2>
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <input 
                type="checkbox" 
                id="linkedin-enabled"
                checked={linkedin.api_enabled} 
                onChange={(e) => setLinkedin({ ...linkedin, api_enabled: e.target.checked })}
                className="rounded"
              />
              <label htmlFor="linkedin-enabled" className="text-sm">
                Enable LinkedIn API integration
              </label>
            </div>
            
            {linkedin.api_enabled && (
              <>
                <input 
                  className="input w-full" 
                  placeholder="Access Token" 
                  type="password"
                  value={linkedin.access_token} 
                  onChange={(e) => setLinkedin({ ...linkedin, access_token: e.target.value })} 
                />
                <div className="grid grid-cols-2 gap-3">
                  <input 
                    className="input" 
                    placeholder="API Base URL"
                    value={linkedin.api_base} 
                    onChange={(e) => setLinkedin({ ...linkedin, api_base: e.target.value })} 
                  />
                  <input 
                    className="input" 
                    placeholder="API Version"
                    value={linkedin.api_version} 
                    onChange={(e) => setLinkedin({ ...linkedin, api_version: e.target.value })} 
                  />
                </div>
              </>
            )}
          </div>
          
          <div className="flex items-center gap-3 mt-4">
            <button 
              className="btn btn-secondary" 
              onClick={saveLinkedin} 
              disabled={savingLinkedin || !linkedin.api_enabled}
            >
              {savingLinkedin ? "Saving..." : "Save"}
            </button>
            <button 
              className="btn" 
              onClick={testLinkedin} 
              disabled={testingLinkedin || !linkedin.api_enabled}
            >
              {testingLinkedin ? "Testing..." : "Test connection"}
            </button>
          </div>
          
          {linkedinMsg && <p className="text-sm mt-3">{linkedinMsg}</p>}
          
          <div className="mt-4 p-3 bg-gray-50 rounded text-xs text-gray-600">
            <p><strong>Note:</strong> LinkedIn API access requires:</p>
            <ul className="list-disc list-inside mt-1 space-y-1">
              <li>LinkedIn Developer Account</li>
              <li>API Application with appropriate permissions</li>
              <li>Valid access token with sufficient scope</li>
            </ul>
          </div>
        </section>
      </div>
    </DashLayout>
  );
}
