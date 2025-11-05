# 🚀 START HERE - Quick Guide

## The Problem
- ❌ LinkedIn blocks automated scraping (Playwright)
- ✅ Chrome extension works because it uses your real browser

## What To Do Right Now

### 1️⃣ Configure Extension (30 seconds)

**Open Chrome → Click extension icon → Enter:**

```
API Base URL: http://localhost:3000
Extension Token: U5P7mLoi423wg8xK29ImnVWUuH4WVcD9zZBK+XzvKo8=
```

Click **Save** ✓

---

### 2️⃣ Capture LinkedIn Data (30 seconds)

1. Open LinkedIn URL in Chrome (copy from error page)
2. Scroll to see results
3. Click extension icon → "Capture this page"
4. Check terminal - you'll see learned codes!

---

## Visual Guide

```
Your Browser (Chrome)
┌─────────────────────────────────────┐
│                                      │
│  [Top-right corner]                  │
│         👁️ ← Click this icon        │
│                                      │
│  Opens popup:                       │
│  ┌──────────────────────────────┐  │
│  │ API URL: http://localhost... │  │
│  │ Token: U5P7mLoi423wg8xK...    │  │
│  │ [ Save ]                      │  │
│  └──────────────────────────────┘  │
│                                      │
└─────────────────────────────────────┘
```

---

## ⚠️ Important Notes

- **Don't click titles** on dashboard results page (triggers Playwright - fails)
- **Do use** Chrome extension on LinkedIn page (works perfectly)
- Extension runs in your browser → LinkedIn can't detect it

---

## Success Looks Like This

**Terminal output:**
```
POST /api/linkedin/ingest-extension 200
{
  ok: true,
  learned: {
    locations: ['101452733'],
    industries: ['96'],
    companies: [...]
  }
}
```

**Database:** New facet codes added automatically!

---

## Troubleshooting

**Can't find extension icon?**
- Go to `chrome://extensions`
- Find "LinkedIn Capture (Safe)"
- Click the pin icon

**Dev server not running?**
```powershell
cd frontend
npm run dev
```

**401 error?**
- Check you pasted the exact token
- Make sure `.env.local` has `EXTENSION_SHARED_SECRET` set
- Restart dev server

---

## That's It!

Once configured, just click extension → capture whenever you want to learn LinkedIn codes!

