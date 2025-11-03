# Step 3: Install Extension & Capture Session

## 📦 Part 1: Load the Extension in Chrome

### Step-by-Step:

1. **Open Chrome Extensions page:**
   - Type in address bar: `chrome://extensions/`
   - OR: Three dots menu (⋮) → More tools → Extensions

2. **Enable Developer Mode:**
   - Toggle "Developer mode" switch (top-right)

3. **Load the Extension:**
   - Click "Load unpacked"
   - Navigate to: `C:\Users\Lenovo\Projects\b2b-leadgen-ai\frontend\public\linkedin-cookie-capture-extension`
   - Click "Select Folder"

4. **Verify Installation:**
   - You should see "LinkedIn Lead Hunter - Cookie Capture" in the list
   - Pin it to toolbar: Click the puzzle icon → Pin "LinkedIn Lead Hunter - Cookie Capture"

---

## 🔐 Part 2: Set Your User ID

### Using the Extension Popup (RECOMMENDED):

1. **Open the extension popup:**
   - Click the extension icon (👤) in Chrome toolbar

2. **Enter your User ID:**
   - Paste: `36e77ed3-6661-475a-af1d-46cf92251ef3`
   - Click "Set User ID"

3. **Verify:**
   - Click "Capture Session"
   - If it shows "User ID not set" → try again
   - If it shows your User ID → Success! ✅

---

## 🎯 Part 3: Capture Your LinkedIn Session

### Steps:

1. **Log into LinkedIn:**
   - Open: https://www.linkedin.com
   - Log in with your credentials

2. **Capture the Session:**
   - Click extension icon
   - Click "Capture Session"
   - Wait for "✅ Session captured successfully!"

3. **Verify in Dashboard:**
   - Go to: http://localhost:3000/dashboard
   - You should see your LinkedIn session listed
   - Status should be "active"

---

## ✅ Success Checklist:

- [ ] Extension loaded in Chrome
- [ ] Extension pinned to toolbar
- [ ] User ID set successfully
- [ ] Logged into LinkedIn
- [ ] Session captured successfully
- [ ] Session appears in dashboard

---

## 🎉 Next: Try Scraping!

Once your session is captured, try scraping again:
1. Go to Dashboard
2. Select a Lead Hunter item
3. Click "View Results"
4. It should work automatically now! 🚀

---

**Need help?** Check `START_HERE.md` for full instructions.

