# 📝 SIMPLE STEPS - Exactly Where to Do Each Step

## ✅ Step 1: Install Extension
**WHERE:** Chrome Extensions Page

```
1. Open: chrome://extensions/
2. Enable Developer mode (top right toggle)
3. Click "Load unpacked"
4. Select folder: frontend/public/linkedin-cookie-capture-extension
5. Done! ✅
```

---

## ✅ Step 2: Set User ID  
**WHERE:** Lead Hunter App (NOT extensions page!)

```
1. Open: http://localhost:3000 (your Lead Hunter app)
2. Press F12 (opens DevTools)
3. Click "Console" tab
4. Type this command:
   chrome.storage.local.set({userId: 'YOUR_USER_ID'});
5. Press Enter
6. Done! ✅
```

**NOT on chrome://extensions/ page!**  
**On your Lead Hunter website!**

---

## ✅ Step 3: Capture Session
**WHERE:** LinkedIn Website

```
1. Go to: https://www.linkedin.com
2. Log into LinkedIn
3. Click extension icon (top right toolbar)
4. Click "Capture Session"
5. Done! ✅
```

---

## 📍 Summary: Where Each Step Happens

| Step | What | Where |
|------|------|-------|
| 1 | Install Extension | chrome://extensions/ |
| 2 | Set User ID | http://localhost:3000 (F12 → Console) |
| 3 | Capture Session | https://www.linkedin.com |

---

## 🎯 Step-by-Step in Detail

### Step 1: chrome://extensions/ Page
```
1. Open Chrome
2. Type: chrome://extensions/
3. Toggle "Developer mode" ON
4. Click "Load unpacked"
5. Browse to: C:\Users\Lenovo\Projects\b2b-leadgen-ai\frontend\public\linkedin-cookie-capture-extension
6. Click "Select Folder"
✅ Extension installed!
```

### Step 2: Lead Hunter App (http://localhost:3000)
```
1. Open your Lead Hunter app: http://localhost:3000
2. Press F12 (opens DevTools at bottom of page)
3. Click "Console" tab
4. Copy and paste this command:
   chrome.storage.local.set({userId: 'PASTE_YOUR_ID_HERE'});
5. Press Enter
✅ User ID set!
```

### Step 3: LinkedIn Website
```
1. Go to: https://www.linkedin.com
2. Log in to your LinkedIn account
3. Click the extension icon (top right, near address bar)
4. A popup opens
5. Click "Capture Session" button
✅ Session captured!
```

---

## 🔍 Find Your User ID

**Option 1: Check database**
```sql
SELECT id FROM users WHERE email = 'your@email.com';
```

**Option 2: Check in browser**
- Press F12 on Lead Hunter app
- Go to Console tab
- Type: `localStorage`
- Look for your user info

---

## ❓ Common Confusion

**Q: Do I set User ID on chrome://extensions/ page?**  
A: ❌ NO! You set it on your Lead Hunter app (localhost:3000)

**Q: Where do I run the chrome.storage.local command?**  
A: ✅ On your Lead Hunter app, press F12, go to Console tab

**Q: Can I do Step 2 on chrome://extensions/ page?**  
A: ❌ NO - you must do it on your Lead Hunter website

---

## ✅ Correct Flow

```
Chrome Extensions Page (chrome://extensions/)
    ↓ Install extension ✅
    
Lead Hunter App (http://localhost:3000)
    ↓ Open app, press F12 → Console
    ↓ Run: chrome.storage.local.set({userId: 'YOUR_ID'});
    ✅ User ID set
    
LinkedIn Website (linkedin.com)
    ↓ Log in, click extension icon
    ↓ Click "Capture Session"
    ✅ Session captured!
```

**Each step happens in a DIFFERENT place!** ✅

