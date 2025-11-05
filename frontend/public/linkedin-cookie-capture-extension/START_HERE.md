# 🚀 START HERE - Simple 3-Step Guide

## ✅ You Just Fixed the Extension!

The manifest.json file is now fixed. You can install the extension.

---

## 📝 What to Do Next (3 Simple Steps)

### **Step 1: Install Extension** (2 minutes)

1. Open Chrome
2. Type this in address bar: `chrome://extensions/`
3. Turn ON "Developer mode" (top right)
4. Click "Load unpacked" button
5. Go to this folder:
   ```
   C:\Users\Lenovo\Projects\b2b-leadgen-ai\frontend\public\linkedin-cookie-capture-extension
   ```
6. Click "Select Folder"
7. Done! ✅ Extension installed

---

### **Step 2: Set Your User ID** (30 seconds)

1. Open your Lead Hunter app: http://localhost:3000
2. Press `F12` (opens DevTools)
3. Click "Console" tab
4. Type this command (replace YOUR_ID with your actual user ID):
   ```javascript
   chrome.storage.local.set({userId: 'YOUR_ID_HERE'});
   ```
5. Press Enter
6. Done! ✅

**How to find YOUR_ID?**
- It's a UUID like: `12345678-1234-1234-1234-123456789abc`
- Check your database: `SELECT id FROM users;`

---

### **Step 3: Capture Session** (30 seconds)

1. Open LinkedIn in Chrome
2. Log into LinkedIn
3. Click the extension icon in toolbar (top right)
4. Click "Capture Session" button
5. Wait for "Success!" message
6. Done! ✅

---

## 🎉 Now You Can Scrape!

1. Go to Lead Hunter dashboard
2. Select your LinkedIn session
3. Click "Scrape"
4. Works automatically! ✅

---

## ❓ Common Questions

**Q: Where is the extension folder?**
A: `C:\Users\Lenovo\Projects\b2b-leadgen-ai\frontend\public\linkedin-cookie-capture-extension`

**Q: How to find user ID?**
A: Run in database: `SELECT id FROM users WHERE email = 'your@email.com';`

**Q: Extension doesn't show icon?**
A: That's OK! It still works. Click the puzzle piece (⋮) icon in toolbar to find it.

**Q: "Capture Session" fails?**
A: Make sure you're logged into LinkedIn first.

---

## 📍 Quick Reference

| Step | Action | Time |
|------|--------|------|
| 1 | Install extension | 2 min |
| 2 | Set User ID | 30 sec |
| 3 | Capture session | 30 sec |
| **Total** | **3 minutes** | ✅ |

---

## 🎯 That's It!

After these 3 steps:
- ✅ Extension installed
- ✅ User ID set
- ✅ Session captured
- ✅ Ready to scrape!

**No more manual login during scraping!** 🎉

