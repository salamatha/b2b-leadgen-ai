# 📦 How to Install the Extension - Step by Step

## Quick Install (5 Minutes)

### ✅ Step 1: Open Chrome Extensions Page

**Option A - URL**:
```
1. Copy this URL: chrome://extensions/
2. Paste into Chrome address bar
3. Press Enter
```

**Option B - Menu**:
```
1. Click Chrome menu (⋮) in top right
2. Go to "Extensions"
3. Click "Manage Extensions" at the bottom
```

---

### ✅ Step 2: Enable Developer Mode

1. Look for **"Developer mode"** toggle in the top right
2. **Turn it ON** (toggle should turn blue)
3. You'll see new buttons appear: "Load unpacked", "Pack extension", "Update"

---

### ✅ Step 3: Load the Extension

1. Click **"Load unpacked"** button (appears after enabling Developer mode)
2. Navigate to this folder:
   ```
   C:\Users\Lenovo\Projects\b2b-leadgen-ai\frontend\public\linkedin-cookie-capture-extension
   ```
3. Click **"Select Folder"**
4. Extension installed! ✅

---

### ✅ Step 4: Find Your User ID

**Open Chrome DevTools**:
1. Open your Lead Hunter app: `http://localhost:3000`
2. Press `F12` to open DevTools
3. Go to **Console** tab
4. Run this command (replace with YOUR user ID):
   ```javascript
   chrome.storage.local.set({userId: 'YOUR_USER_ID_HERE'});
   ```

**How to find your User ID**:
- Check database: `SELECT id FROM users WHERE email = 'your-email@example.com';`
- Or check your authentication token in localStorage

---

### ✅ Step 5: Test the Extension

1. **Log into LinkedIn** in Chrome
2. **Click the extension icon** in the toolbar (top right, near search bar)
3. You should see a popup with:
   - "Set User ID" button
   - "Capture Session" button
4. Click **"Capture Session"**
5. Should see: **"Session captured successfully!"**

---

## 🎯 Complete Installation

### What You Need:

| Step | What | Where |
|------|------|-------|
| 1 | Open extensions page | `chrome://extensions/` |
| 2 | Enable Developer mode | Toggle in top right |
| 3 | Load unpacked | Click button |
| 4 | Select folder | `frontend/public/linkedin-cookie-capture-extension/` |
| 5 | Set User ID | Chrome DevTools console |
| 6 | Test extension | Capture session on LinkedIn |

---

## 📸 Visual Guide

### Step 2-3:
```
chrome://extensions/
    ├── Toggle "Developer mode" → ON
    └── Click "Load unpacked"
         ├── Navigate to: frontend/public/linkedin-cookie-capture-extension/
         └── Click "Select Folder"
```

### Step 4:
```
DevTools Console:
    ├── Press F12
    ├── Go to Console tab
    └── Run: chrome.storage.local.set({userId: 'YOUR_ID'});
```

---

## ✅ Verification

### After Installation:

1. ✅ Extension icon appears in toolbar
2. ✅ Click icon → popup opens
3. ✅ See "Capture Session" button
4. ✅ No errors in Chrome

### If You See Errors:

**Error: "Manifest version 3"**
- ✅ This is expected, extension uses V3

**Error: "Missing icon"**
- Ignore it - extension will work without icons

**Error: "Permission denied"**
- Make sure Developer mode is ON

---

## 🎉 You're Done!

After installation:
1. ✅ Extension is loaded
2. ✅ User ID is set
3. ✅ Ready to capture sessions
4. ✅ Ready to scrape LinkedIn!

---

## 📝 Next Steps

### To Capture a Session:

1. **Log into LinkedIn** in Chrome
2. **Click extension icon**
3. **Click "Capture Session"**
4. Wait for success message
5. Done!

### To Scrape:

1. Go to Lead Hunter dashboard
2. Select the captured session
3. Click "Scrape"
4. ✅ Automatic! No login needed

---

## 💡 Tips

- **Extension location**: `C:\Users\Lenovo\Projects\b2b-leadgen-ai\frontend\public\linkedin-cookie-capture-extension\`
- **User ID**: Find in database or from your auth token
- **Sessions expire**: Re-capture every 30 days or when LinkedIn logs you out

---

## ❓ Troubleshooting

### Extension doesn't load:
- ✅ Make sure Developer mode is ON
- ✅ Check folder path is correct
- ✅ Make sure all files are in the folder

### "Capture Session" fails:
- ✅ Make sure you're logged into LinkedIn
- ✅ Check that your user ID is set correctly
- ✅ Check browser console for errors (F12)

### Extension icon missing:
- ✅ Right-click in toolbar → "Pin extension"
- ✅ Or: chrome://extensions/ → Manage extensions

---

## 🚀 Summary

**Installation**:
1. Open `chrome://extensions/`
2. Enable Developer mode
3. Load unpacked → Select folder
4. Set User ID in DevTools console

**Done in 2 minutes!** ✅

