# How to Use the Chrome Extension - Step by Step

## ✅ Current Status
- ✅ Extension installed
- ✅ Secret added to `.env.local`
- ✅ Dev server running
- ⏳ **YOU NEED TO: Configure extension popup**

---

## 📋 Step-by-Step Instructions

### Step 1: Open the Extension Popup

**Option A: Click extension icon**
1. Look at the **top-right** of Chrome (near address bar)
2. Find the **extension icon** (LinkedIn Capture)
3. **Click it**

**Option B: Open from chrome://extensions**
1. Go to `chrome://extensions`
2. Find "LinkedIn Capture (Safe)"
3. Click the **eye icon** or **popup button**

---

### Step 2: Configure the Popup

You'll see a popup window like this:

```
┌─────────────────────────────┐
│   LinkedIn Capture          │
├─────────────────────────────┤
│                             │
│   API Base URL              │
│   [                          ] ← Type: http://localhost:3000
│                             │
│   Extension Token           │
│   [                          ] ← Paste: U5P7mLoi423wg8xK29ImnVWUuH4WVcD9zZBK+XzvKo8=
│                             │
│   [   Save   ]              │ ← Click Save
│   [Capture this page]       │
│                             │
│   <status appears here>     │
└─────────────────────────────┘
```

**Enter:**
- **API Base URL**: `http://localhost:3000`
- **Extension Token**: `U5P7mLoi423wg8xK29ImnVWUuH4WVcD9zZBK+XzvKo8=`

**Then click "Save"** - you should see "Saved ✓"

---

### Step 3: Open LinkedIn in Chrome

1. Go to this URL in Chrome:
   ```
   https://www.linkedin.com/search/results/companies/?keywords=SAP&companyHqGeo=["101452733"]&industryCompanyVertical=["96"]&companySize=%5B%22C%22%5D&origin=FACETED_SEARCH
   ```

2. Make sure you're **logged in** to LinkedIn

3. **Scroll down** to load all results on the page

---

### Step 4: Capture with Extension

1. **Click the extension icon** again (in Chrome toolbar)

2. **Click "Capture this page"**

3. **Look at your terminal** - you should see:
   ```
   POST /api/linkedin/ingest-extension 200
   ```

4. **Check logs** for learned codes:
   ```
   learned: { 
     locations: ['101452733'], 
     industries: ['96'], 
     companies: [...] 
   }
   ```

---

## 🎯 What This Does

The extension will:
- ✅ Capture visible LinkedIn results from the page
- ✅ Extract facet codes from the URL (locations, industries, etc.)
- ✅ Send data to your backend `/api/linkedin/ingest-extension`
- ✅ Store learned codes in your database
- ✅ Feed data back to your LLM to improve search quality

---

## ❌ Don't Do This

**Don't click titles on the dashboard results page** - it triggers Playwright which gets blocked.

**Instead:** Use the Chrome extension on the LinkedIn page directly.

---

## 🐛 Troubleshooting

**Can't find extension icon?**
- Go to `chrome://extensions`
- Find "LinkedIn Capture (Safe)"
- Click the **pin icon** to add it to toolbar

**Popup doesn't open?**
- Reload the extension (click reload button in chrome://extensions)
- Try clicking the extension icon again

**401 Unauthorized error?**
- Check that you pasted the exact token: `U5P7mLoi423wg8xK29ImnVWUuH4WVcD9zZBK+XzvKo8=`
- Make sure dev server is running
- Check `.env.local` has `EXTENSION_SHARED_SECRET` set

**Dev server not running?**
```powershell
cd frontend
npm run dev
```

---

## 📸 Visual Guide

### Where to Find Extension Icon:

```
┌─────────────────────────────────────────┐
│  Chrome Browser                          │
├─────────────────────────────────────────┤
│                                          │
│  [address bar]              [extensions] │
│                                      👁️  │ ← Extension icon here
│                                          │
└─────────────────────────────────────────┘
```

### Extension Popup Appearance:

```
┌─────────────────────────────┐
│   LinkedIn Capture          │
├─────────────────────────────┤
│                             │
│   API Base URL              │
│   http://localhost:3000     │
│                             │
│   Extension Token           │
│   U5P7mLoi423wg8xK...       │
│                             │
│   [   Save   ]              │
│   [Capture this page]       │
│                             │
│   Saved ✓                   │
└─────────────────────────────┘
```

---

## ✨ You're All Set!

Once configured, just:
1. Open any LinkedIn search page
2. Click extension → Capture
3. Check terminal for learned codes!

The extension bypasses LinkedIn's anti-automation because it runs in your real browser with your real session.

