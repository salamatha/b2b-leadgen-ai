# ⚠️ WHERE TO RUN THE COMMAND

## Important: Run on Lead Hunter App!

**You got that error because you ran it on the wrong page.**

---

## ✅ Correct Place to Run:

### 1. Open Your Lead Hunter App
```
URL: http://localhost:3000
```

### 2. Press F12 (opens DevTools)

### 3. Click "Console" tab

### 4. Type: `allow pasting` (if prompted)

### 5. Paste this command:
```javascript
chrome.storage.local.set({userId: 'YOUR_USER_ID_HERE'});
```

### 6. Replace 'YOUR_USER_ID_HERE' with your actual user ID

### 7. Press Enter

---

## ❌ DON'T Run Here:

- ❌ chrome://extensions/ page
- ❌ chrome://settings/ page
- ❌ Any chrome:// page

**These pages don't have access to `chrome.storage`!**

---

## ✅ DO Run Here:

- ✅ http://localhost:3000 (your Lead Hunter app)
- ✅ https://www.linkedin.com (LinkedIn page)
- ✅ Any regular website

**These pages have extension access!**

---

## 🎯 Quick Test

To see if you're on the right page:

1. Check the URL - should be: `http://localhost:3000`
2. In Console, type: `chrome`
3. Press Enter
4. Should see: `ChromeAPI { ... }`
5. If you see: `undefined` → You're on the wrong page!

---

## ✅ Summary

**Step 2 happens on:**
- Your Lead Hunter app (http://localhost:3000) ✅
- NOT on chrome://extensions/ page ❌

**To set User ID:**
1. Go to: http://localhost:3000
2. Press F12
3. Console tab
4. Run: `chrome.storage.local.set({userId: 'YOUR_ID'});`

