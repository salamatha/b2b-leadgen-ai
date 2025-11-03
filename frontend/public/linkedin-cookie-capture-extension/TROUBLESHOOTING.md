# Troubleshooting "Failed to fetch" Error

## Issue
Extension shows "Error: Failed to fetch" when trying to capture session.

## Common Causes

### 1. Server Not Running
- **Check**: Visit `http://localhost:3000` in your browser
- **Fix**: Start your dev server with `npm run dev` from the `frontend` directory

### 2. CORS Error
- **Check**: Open DevTools (F12) → Console tab → Look for "CORS" or "Access-Control-Allow-Origin"
- **Fix**: Already handled in the API endpoint

### 3. Wrong Port
- **Check**: Verify server is running on port 3000
- **Fix**: Extension is hardcoded to `localhost:3000` - make sure your server runs on this port

### 4. Network Connectivity
- **Check**: Can you access `http://localhost:3000/api/linkedin/save-session` directly in browser?
- **Fix**: Should show "Method Not Allowed" (this is normal - it's a POST endpoint)

## Debug Steps

### Step 1: Check Browser Console
1. Open the extension popup
2. Right-click on extension icon → "Inspect popup"
3. Check Console tab for errors
4. Look for:
   - Network errors
   - CORS errors
   - User ID issues

### Step 2: Check Network Tab
1. Open DevTools (F12) on any page
2. Go to Network tab
3. Click "Capture Session" in extension
4. Look for the request to `localhost:3000`
5. Check:
   - Request URL
   - Status code
   - Response headers

### Step 3: Verify Backend
1. Visit: `http://localhost:3000/api/linkedin/save-session`
2. Should see: `{"error":"Method POST not allowed"}` (this confirms endpoint exists)

### Step 4: Test API Manually
Run this in your browser console (on a regular webpage):

```javascript
fetch('http://localhost:3000/api/linkedin/save-session', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'x-user-id': 'YOUR_USER_ID_HERE'
  },
  body: JSON.stringify({
    storageState: {
      cookies: [],
      origins: []
    },
    sessionName: 'Test Session',
    source: 'browser-extension'
  })
}).then(r => r.json()).then(console.log).catch(console.error);
```

If this fails, the issue is with network/CORS, not the extension.

## Quick Fixes

### Fix 1: Reload Extension
1. Go to `chrome://extensions/`
2. Find "LinkedIn Lead Hunter - Cookie Capture"
3. Click reload button
4. Try again

### Fix 2: Check User ID
1. Click extension icon
2. Click "Set User ID"
3. Verify your user ID is correct
4. Try capturing again

### Fix 3: Check LinkedIn Login
1. Make sure you're on `www.linkedin.com`
2. Make sure you're logged in
3. Try extension popup again

## Still Not Working?

Share these details:
1. Browser console errors (screenshot)
2. Network tab requests (screenshot)
3. Server terminal output
4. What happens when you click "Capture Session"

