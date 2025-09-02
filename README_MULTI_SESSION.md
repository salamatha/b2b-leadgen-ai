# Multi-Session LinkedIn Management System

This system allows users to manage multiple LinkedIn sessions and select which session to use for each lead hunter operation.

## Features

- **Multiple Sessions per User**: Users can create and manage multiple LinkedIn sessions
- **Session Selection**: Choose which session to use for each lead hunter
- **Persistent Storage**: Sessions are stored in the database and persist across restarts
- **Session Management**: Add, delete, and test sessions through the UI
- **No Reconnection Required**: Sessions remain active until manually deleted

## Database Schema

### Updated `linkedin_sessions` Table

```sql
CREATE TABLE linkedin_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL,                    -- User-friendly session name
  email text,                           -- LinkedIn email (optional)
  is_active boolean DEFAULT true,       -- Soft delete flag
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  storage_state jsonb NOT NULL,         -- Playwright storage state
  session_json jsonb,                   -- Additional metadata
  last_used_at timestamptz             -- Track usage
);
```

### Updated `agents` Table

```sql
ALTER TABLE agents ADD COLUMN linkedin_session_id uuid;
```

## API Endpoints

### Session Management

- `GET /api/linkedin-sessions?user_id={userId}` - Get all sessions for a user
- `POST /api/linkedin-sessions` - Create a new session
- `POST /api/linkedin-sessions/{sessionId}/test` - Test a session
- `DELETE /api/linkedin-sessions/{sessionId}` - Delete a session (soft delete)
- `PATCH /api/linkedin-sessions/{sessionId}` - Update session name/email

### People Search (Updated)

- `GET /api/people?query={query}&session_id={sessionId}` - Search using specific session

## Usage

### 1. Create a Session

```typescript
// Frontend
const createSession = async () => {
  const response = await fetch("/api/linkedin-sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      user_id: "user-123",
      name: "My Personal LinkedIn",
      email: "user@example.com"
    })
  });
  const session = await response.json();
};
```

### 2. Use a Session for Search

```typescript
// Frontend
const search = async () => {
  const response = await fetch(`/api/people?query=IT+Manager&session_id=${selectedSessionId}`);
  const results = await response.json();
};
```

### 3. Backend Session Usage

```typescript
// Backend
import { withLinkedInSession } from "../src/utils/linkedin/sessionManager";

const results = await withLinkedInSession(sessionId, async (ctx, page) => {
  // Your LinkedIn automation code here
  return await searchPeople(query);
}, { headless: true });
```

## Components

### SessionManager

Full-featured session management component with:
- Create new sessions
- List existing sessions
- Test sessions
- Delete sessions
- Session selection

### LeadHunterSessionSelector

Lightweight session selector for lead hunter configuration:
- Dropdown selection
- Automatic agent session assignment
- Session validation

## Migration

Run the migration script to update your existing database:

```bash
psql -d your_database -f scripts/migrate-sessions.sql
```

## Security Considerations

- Sessions are user-scoped (users can only access their own sessions)
- Soft delete prevents accidental data loss
- Session storage states are encrypted in the database
- No session data is exposed in API responses (only metadata)

## Benefits

1. **No Reconnection Issues**: Sessions persist and don't need to be recreated
2. **Multiple Accounts**: Users can manage multiple LinkedIn accounts
3. **Flexible Assignment**: Different lead hunters can use different sessions
4. **Better UX**: No more "session expired" errors requiring manual reconnection
5. **Scalable**: Supports unlimited sessions per user

## Example Workflow

1. User creates multiple LinkedIn sessions (Personal, Business, etc.)
2. User creates different lead hunters for different purposes
3. Each lead hunter is assigned a specific LinkedIn session
4. Lead hunters run independently using their assigned sessions
5. Sessions remain active until manually deleted
6. Users can test sessions to verify they're working
7. Users can switch session assignments as needed

This system eliminates the need for session clearing/reconnection and provides a much more robust and user-friendly experience.
