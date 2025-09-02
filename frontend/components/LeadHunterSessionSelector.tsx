import { useState, useEffect } from "react";

interface LinkedInSession {
  id: string;
  name: string;
  email?: string;
  created_at: string;
  last_used_at?: string;
  is_active: boolean;
}

interface LeadHunterSessionSelectorProps {
  userId: string;
  agentId?: string;
  selectedSessionId?: string;
  onSessionSelect: (sessionId: string) => void;
}

export default function LeadHunterSessionSelector({ 
  userId, 
  agentId, 
  selectedSessionId, 
  onSessionSelect 
}: LeadHunterSessionSelectorProps) {
  const [sessions, setSessions] = useState<LinkedInSession[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchSessions = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem("token");
      const response = await fetch(`/api/linkedin-sessions`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        console.error("Failed to fetch sessions:", errorData);
        setSessions([]);
        return;
      }
      
      const data = await response.json();
      // Ensure data is an array
      setSessions(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Failed to fetch sessions:", error);
      setSessions([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (userId) {
      fetchSessions();
    }
  }, [userId]);

  const updateAgentSession = async (sessionId: string) => {
    if (!agentId) return;

    try {
      const response = await fetch(`/api/agents/${agentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          linkedin_session_id: sessionId
        })
      });

      if (!response.ok) {
        const error = await response.json();
        console.error("Failed to update agent session:", error);
      }
    } catch (error) {
      console.error("Failed to update agent session:", error);
    }
  };

  const handleSessionSelect = (sessionId: string) => {
    onSessionSelect(sessionId);
    updateAgentSession(sessionId);
  };

  if (loading) {
    return <div className="text-sm text-gray-500">Loading sessions...</div>;
  }

  if (!sessions || sessions.length === 0) {
    return (
      <div className="text-sm text-amber-600">
        ⚠️ No LinkedIn sessions found. Please create a session first.
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-gray-700">
        LinkedIn Session
      </label>
      <select
        value={selectedSessionId || ""}
        onChange={(e) => handleSessionSelect(e.target.value)}
        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
      >
        <option value="">Select a LinkedIn session</option>
        {Array.isArray(sessions) && sessions.map((session) => (
          <option key={session.id} value={session.id}>
            {session.name} {session.email && `(${session.email})`}
          </option>
        ))}
      </select>
      {selectedSessionId && (
        <p className="text-xs text-gray-500">
          Selected session will be used for this lead hunter's LinkedIn operations
        </p>
      )}
    </div>
  );
}
