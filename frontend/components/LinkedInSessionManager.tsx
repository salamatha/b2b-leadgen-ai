import React, { useState, useEffect } from 'react';
import Image from 'next/image';

interface LinkedInSession {
  id: string;
  session_name: string;
  email?: string;
  session_status: 'active' | 'inactive' | 'expired' | 'error';
  last_used_at?: string;
  expires_at?: string;
  created_at: string;
  updated_at: string;
  profile_data?: {
    fullName?: string;
    profileImageUrl?: string;
    profileUrl?: string;
    title?: string;
    linkedinId?: string;
  };
}

interface SessionManagerProps {
  userId?: string;
}

export default function LinkedInSessionManager({ userId = 'mock-user-id' }: SessionManagerProps) {
  const [sessions, setSessions] = useState<LinkedInSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [newSessionName, setNewSessionName] = useState('');
  const [newSessionEmail, setNewSessionEmail] = useState('');
  const [selectedSession, setSelectedSession] = useState<LinkedInSession | null>(null);
  const [showCreateDialog, setShowCreateDialog] = useState(false);

  useEffect(() => {
    loadSessions();
  }, []);

  const getUid = (): string => {
    if (typeof window === 'undefined') return '';
    let uid = localStorage.getItem('userId') || '';
    const v4re = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    const makeUuid = () => {
      if (typeof crypto !== 'undefined' && typeof (crypto as any).randomUUID === 'function') {
        return (crypto as any).randomUUID();
      }
      // lightweight UUID v4 fallback
      const rnd = () => Math.floor((1 + Math.random()) * 0x10000).toString(16).substring(1);
      return `${rnd()}${rnd()}-${rnd()}-4${rnd().slice(0,3)}-${((8 + Math.random()*4)|0).toString(16)}${rnd().slice(0,3)}-${rnd()}${rnd()}${rnd()}`;
    };
    if (!uid || !v4re.test(uid)) {
      uid = makeUuid();
      localStorage.setItem('userId', uid);
    }
    return uid;
  };

  const loadSessions = async () => {
    try {
      setLoading(true);
      const response = await fetch('/api/linkedin/sessions', {
        headers: {
          'x-user-id': getUid()
        }
      });
      
      if (response.ok) {
        const data = await response.json();
        setSessions(data.sessions || []);
      } else {
        console.error('Failed to load sessions');
      }
    } catch (error) {
      console.error('Error loading sessions:', error);
    } finally {
      setLoading(false);
    }
  };

  const createNewSession = async () => {
    if (!newSessionName.trim()) return;

    try {
      setCreating(true);
      const response = await fetch('/api/linkedin/login-session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': getUid()
        },
        body: JSON.stringify({
          userId: getUid(),
          session_name: newSessionName.trim(),
          email: newSessionEmail.trim() || undefined
        })
      });

      const data = await response.json();
      
      if (response.ok) {
        if (data.status === 'completed') {
          // Login completed successfully
          setNewSessionName('');
          setNewSessionEmail('');
          setShowCreateDialog(false);
          loadSessions(); // Reload sessions immediately
          alert('LinkedIn login completed successfully! Session saved.');
        } else if (data.status === 'error') {
          // Login failed
          alert(`Login failed: ${data.message || data.error}`);
        } else {
          // This shouldn't happen with the new API
          alert('Unexpected response from login session API');
        }
      } else {
        alert(`Error: ${data.error || 'Failed to start login session'}`);
      }
    } catch (error) {
      console.error('Error creating session:', error);
      alert('Failed to create session');
    } finally {
      setCreating(false);
    }
  };

  const deleteSession = async (sessionId: string, sessionName: string) => {
    if (!confirm(`Are you sure you want to delete the session "${sessionName}"?`)) {
      return;
    }

    try {
      const response = await fetch(`/api/linkedin/sessions?sessionId=${sessionId}`, {
        method: 'DELETE',
        headers: {
          'x-user-id': getUid()
        }
      });

      if (response.ok) {
        loadSessions();
      } else {
        const data = await response.json();
        alert(`Error: ${data.error}`);
      }
    } catch (error) {
      console.error('Error deleting session:', error);
      alert('Failed to delete session');
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'active':
        return <span className="text-green-500">✅</span>;
      case 'inactive':
        return <span className="text-yellow-500">⏰</span>;
      case 'expired':
        return <span className="text-orange-500">⚠️</span>;
      case 'error':
        return <span className="text-red-500">❌</span>;
      default:
        return <span className="text-gray-500">❓</span>;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
        return 'bg-green-100 text-green-800';
      case 'inactive':
        return 'bg-yellow-100 text-yellow-800';
      case 'expired':
        return 'bg-orange-100 text-orange-800';
      case 'error':
        return 'bg-red-100 text-red-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  if (loading) {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-center justify-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          <span className="ml-2">Loading LinkedIn sessions...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">LinkedIn Sessions</h2>
          <p className="text-gray-600">Manage your LinkedIn browser sessions for scraping</p>
        </div>
        
        {showCreateDialog && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg p-6 w-full max-w-md mx-4">
              <h3 className="text-lg font-semibold mb-4">Create New LinkedIn Session</h3>
              <div className="space-y-4">
                <div>
                  <label htmlFor="sessionName" className="block text-sm font-medium text-gray-700 mb-1">
                    Session Name
                  </label>
                  <input
                    id="sessionName"
                    type="text"
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="e.g., Work Account, Personal Account"
                    value={newSessionName}
                    onChange={(e) => setNewSessionName(e.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="sessionEmail" className="block text-sm font-medium text-gray-700 mb-1">
                    LinkedIn Email (Optional)
                  </label>
                  <input
                    id="sessionEmail"
                    type="email"
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="your.email@example.com"
                    value={newSessionEmail}
                    onChange={(e) => setNewSessionEmail(e.target.value)}
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={createNewSession}
                    disabled={creating || !newSessionName.trim()}
                    className="flex-1 bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {creating ? 'Waiting for Login...' : 'Start Login Process'}
                  </button>
                  <button
                    onClick={() => setShowCreateDialog(false)}
                    className="flex-1 bg-gray-200 text-gray-800 px-4 py-2 rounded-md hover:bg-gray-300"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
        
        <button
          onClick={() => setShowCreateDialog(true)}
          className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 flex items-center gap-2"
        >
          <span>+</span>
          Add New Session
        </button>
      </div>

      {/* Sessions Grid */}
      {sessions.length === 0 ? (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 text-center">
          <div className="text-gray-400 text-6xl mb-4">⚠️</div>
          <h3 className="text-lg font-semibold mb-2">No LinkedIn Sessions</h3>
          <p className="text-gray-600 mb-4">
            Create your first LinkedIn session to start scraping data.
          </p>
          <button
            onClick={() => setShowCreateDialog(true)}
            className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 flex items-center gap-2 mx-auto"
          >
            <span>+</span>
            Add New Session
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {sessions.map((session) => (
            <div key={session.id} className="bg-white rounded-lg shadow-sm border border-gray-200 hover:shadow-lg transition-shadow">
              <div className="p-4 flex items-center gap-4">
                <div className="w-10 h-10 rounded-full overflow-hidden bg-gray-100 flex items-center justify-center">
                  {session.profile_data?.profileImageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={session.profile_data.profileImageUrl} alt={session.profile_data?.fullName || 'Avatar'} className="w-10 h-10 object-cover" />
                  ) : (
                    <span className="text-gray-400">👤</span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="truncate">
                      <div className="text-sm text-gray-500 truncate">{session.session_name}</div>
                      <div className="text-base font-semibold truncate">{session.profile_data?.fullName || 'LinkedIn User'}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {getStatusIcon(session.session_status)}
                      <span className={`px-2 py-1 text-xs rounded-full ${getStatusColor(session.session_status)}`}>
                        {session.session_status}
                      </span>
                    </div>
                  </div>
                  {session.profile_data?.title && (
                    <div className="text-sm text-gray-600 truncate">{session.profile_data.title}</div>
                  )}
                </div>
              </div>
              <div className="px-4 pb-4 pt-0">
                <div className="flex gap-2">
                  {session.profile_data?.profileUrl && (
                    <button
                      onClick={() => window.open(session.profile_data?.profileUrl, '_blank')}
                      className="flex-1 bg-blue-100 text-blue-700 px-3 py-2 rounded-md hover:bg-blue-200 text-sm"
                    >
                      🔗 View Profile
                    </button>
                  )}
                  <button
                    onClick={() => deleteSession(session.id, session.session_name)}
                    className="flex-1 bg-red-100 text-red-700 px-3 py-2 rounded-md hover:bg-red-200 text-sm"
                  >
                    🗑️ Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

    </div>
  );
}
