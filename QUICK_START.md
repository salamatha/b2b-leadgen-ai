# Quick Start Guide: Using the Chrome Extension

## ❌ Why Not Use Playwright Scraper?
LinkedIn blocks automated browsers (Playwright/Puppeteer) - this is why you're seeing the "anti-automation protection" error.

## ✅ Solution: Chrome Extension
The extension runs in your **real browser** with your **actual LinkedIn session**, so LinkedIn can't detect it!

---

## Setup Steps

### 1. ✅ Secret Already Added
The secret `U5P7mLoi423wg8xK29ImnVWUuH4WVcD9zZBK+XzvKo8=` has been added to your `.env.local` file.

### 2. Restart Dev Server
```powershell
cd frontend
npm run dev
```

### 3. Configure Extension

1. **Open Chrome** → Go to `chrome://extensions`
2. **Find** "LinkedIn Capture (Safe)" extension
3. **Click the extension icon** in Chrome toolbar (or click "Details" then open popup)
4. **Set these values:**
   - **API Base URL**: `http://localhost:3000`
   - **Extension Token**: `U5P7mLoi423wg8xK29ImnVWUuH4WVcD9zZBK+XzvKo8=`
5. **Click "Save"** (you'll see "Saved ✓")

### 4. Capture LinkedIn Results

1. **Open LinkedIn** in your browser
2. **Navigate to a search page**, for example:
   - `https://www.linkedin.com/search/results/companies/?keywords=SAP&companyHqGeo=["101452733"]`
3. **Scroll down** to load all visible results
4. **Click the extension icon** → **Click "Capture this page"**
5. **Check your database** - new facet codes will be learned!

---

## What Gets Captured?

✅ **Company names** from search results  
✅ **Location IDs** from the URL (e.g., `101452733` for Australia)  
✅ **Industry IDs** from the URL (e.g., `96` for IT Services)  
✅ **Company numeric IDs** from company profile pages  

All this data feeds back into your LLM to improve search quality!

---

## Troubleshooting

**"Missing API_BASE or EXT_TOKEN"**
- Make sure you configured the extension popup with both values
- Click "Save" after entering values

**401 Unauthorized**
- Check that the token in extension matches `EXTENSION_SHARED_SECRET` in `.env.local`
- Restart dev server after adding environment variable

**No results captured**
- Make sure you're on a LinkedIn search results page
- Check browser console (F12) for errors
- Verify extension is loaded (chrome://extensions)

**Dev server not running**
```powershell
cd frontend
npm run dev
```

---

## The Extension vs Playwright

| Feature | Playwright Scraper | Chrome Extension |
|---------|-------------------|------------------|
| **Detection** | ❌ Blocked by LinkedIn | ✅ Works perfectly |
| **Session** | Uses stored cookies | Uses your real browser |
| **Captures** | Results on page | Results on page |
| **Learning** | Extracts facet codes | Extracts facet codes |
| **Convenience** | Fully automated | Click to capture |

**Use the extension** to bypass LinkedIn's anti-automation and capture real data!

