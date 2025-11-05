# Chrome Extension Setup Guide

## What Was Implemented

✅ **Chrome Extension** (`frontend/extension/`)
- All 5 extension files created
- Manifest V3 compliant
- Content script for LinkedIn scraping
- Background service worker for API communication
- Popup UI for configuration

✅ **New API Endpoint** (`frontend/pages/api/linkedin/ingest-extension.ts`)
- Separate from existing `/api/linkedin/ingest`
- Uses your existing `parseLinkedInURL` and `ingestMapping` helpers
- Token-based authentication
- Extracts facet codes from URLs automatically

✅ **Environment Variable**
- Added `EXTENSION_SHARED_SECRET` to `env-template.txt`

## Quick Start

### 1. Generate Extension Secret

Run this command to generate a secure random token:

```bash
# On Windows PowerShell:
[Convert]::ToBase64String([System.Security.Cryptography.RandomNumberGenerator]::GetBytes(32))

# On Mac/Linux:
openssl rand -base64 32
```

### 2. Add to `.env.local`

Add the generated secret to your `.env.local` file:

```
EXTENSION_SHARED_SECRET=your-generated-secret-here
```

### 3. Load Extension in Chrome

1. Open Chrome and go to `chrome://extensions`
2. Enable **Developer mode** (toggle in top-right)
3. Click **Load unpacked**
4. Navigate to your project and select the `frontend/extension/` folder

### 4. Configure Extension

1. Click the extension icon in Chrome toolbar
2. Set **API Base URL**: `http://localhost:3000` (or your server URL)
3. Set **Extension Token**: The same value as `EXTENSION_SHARED_SECRET`
4. Click **Save**

### 5. Test It

1. Go to a LinkedIn search page (e.g., company search)
2. Click the extension icon
3. Click **Capture this page**
4. Check your server logs - you should see new facet codes being learned!

## How It Works

1. **Extension captures** visible LinkedIn results from your browser
2. **Sends data** to `/api/linkedin/ingest-extension` with auth token
3. **Backend parses** the LinkedIn URL to extract facet codes (geo IDs, industry IDs, etc.)
4. **Upserts** new codes into your `linkedin_facet` table
5. **Your database grows** with legitimate LinkedIn codes seen in real searches

## What Gets Captured

### From Search URLs:
- Geographic IDs (locations)
- Industry IDs
- Company IDs
- Member IDs

### From Individual Pages:
- Company numeric IDs (from `/company/123456/` URLs)
- Company names

## Supported Pages

- ✅ Company search results
- ✅ People search results  
- ✅ Job search results
- ✅ Individual company pages
- ✅ Individual profile pages

## Security

- Uses shared secret token authentication
- Only accepts POST requests with valid token
- Returns 401 for unauthorized requests

## No Changes to Existing Code

✅ Your existing `/api/linkedin/build` unchanged
✅ Your existing `/api/linkedin/ingest` unchanged  
✅ Your existing `/api/linkedin/scrape` unchanged
✅ All existing helpers (`parseLinkedInURL`, `ingestMapping`) reused

## Troubleshooting

**401 Unauthorized**
- Check that `EXTENSION_SHARED_SECRET` in `.env.local` matches the token in extension popup
- Restart your dev server after adding environment variable

**No results captured**
- Make sure you're on a supported LinkedIn page
- Check browser console for errors
- Verify extension is loaded (chrome://extensions)

**Database errors**
- Ensure database connection is working
- Check that `linkedin_facet` table exists

## Next Steps

Once setup, the extension will automatically learn LinkedIn codes as you browse and capture pages. This data feeds back into your LLM URL builder to improve search quality!

