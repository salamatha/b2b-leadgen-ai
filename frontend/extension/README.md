# LinkedIn Capture Chrome Extension

This Chrome extension captures LinkedIn search results (companies, people, jobs) directly from your browser and sends them to your backend. It bypasses LinkedIn's anti-automation protection because it runs in your actual browser.

## Installation

1. Open Chrome and navigate to `chrome://extensions`
2. Enable **Developer mode** (toggle in top-right corner)
3. Click **Load unpacked**
4. Select the `extension/` folder from this project

## Configuration

1. After installing, click the extension icon in your browser toolbar
2. Enter your **API Base URL** (e.g., `http://localhost:3000` for local development)
3. Enter your **Extension Token** (the same value as `EXTENSION_SHARED_SECRET` in your `.env.local` file)
4. Click **Save**

## Usage

1. Navigate to any LinkedIn search results page:
   - Company search: `https://www.linkedin.com/search/results/companies/...`
   - People search: `https://www.linkedin.com/search/results/people/...`
   - Job search: `https://www.linkedin.com/jobs/search/...`
   - Individual company pages: `https://www.linkedin.com/company/...`
   - Individual profile pages: `https://www.linkedin.com/in/...`

2. Click the extension icon and then click **Capture this page**

3. The extension will:
   - Scrape all visible results on the page
   - Extract facet codes (locations, industries, companies) from the URL
   - Send the data to your backend endpoint `/api/linkedin/ingest-extension`
   - Auto-learn new LinkedIn codes and store them in your database

## Backend Integration

The extension sends data to `/api/linkedin/ingest-extension` which:
- Parses the LinkedIn URL to extract facet codes (geo IDs, industry IDs, company IDs)
- Upserts learned codes into your `linkedin_facet` table
- Stores company IDs found on company profile pages
- Reuses your existing `parseLinkedInURL` and `ingestMapping` helpers

## Environment Variables

Add to your `.env.local`:
```
EXTENSION_SHARED_SECRET=your-long-random-secret-string
```

Generate a secure random string using:
```bash
openssl rand -base64 32
```

## How It Works

1. **Content Script** (`content.js`): Runs on LinkedIn pages, detects the page type (companies/people/jobs), and scrapes visible results using DOM selectors
2. **Background Script** (`background.js`): Receives scraped data and sends it to your backend API
3. **Popup** (`popup.html`): Simple UI to configure API URL and token, trigger captures
4. **Backend** (`/api/linkedin/ingest-extension.ts`): Validates the token, parses URLs, extracts codes, and upserts them into your database

## Security

- The extension uses a shared secret token (`EXTENSION_SHARED_SECRET`) for authentication
- Requests must include the token in the `x-extension-token` header
- Unauthorized requests return 401

## Troubleshooting

- **"Missing API_BASE or EXT_TOKEN"**: Make sure you've configured the extension popup with valid values
- **401 Unauthorized**: Ensure `EXTENSION_SHARED_SECRET` in your `.env.local` matches the token in the extension popup
- **No results captured**: Check browser console for errors, verify you're on a supported LinkedIn page
- **Database errors**: Ensure your database connection is working and the `linkedin_facet` table exists

## Files

- `manifest.json` - Extension configuration
- `popup.html` - Extension popup UI
- `popup.js` - Popup logic (save settings, trigger capture)
- `background.js` - Service worker (handles API requests)
- `content.js` - Content script (runs on LinkedIn pages, does the scraping)

## Notes

- This extension only captures **visible** results on the page (what you can see in your browser)
- It doesn't paginate or scroll automatically - you need to scroll manually to load more results
- Selectors are intentionally simple to match LinkedIn's DOM structure - they may need adjustment if LinkedIn changes their HTML
- The extension respects LinkedIn's rate limits since it operates through your browser session

