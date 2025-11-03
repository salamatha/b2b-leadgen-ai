# LinkedIn Cookie Capture Extension

This is a Chrome extension that captures LinkedIn session cookies from your browser and sends them to your Lead Hunter application.

## Installation Instructions

1. **Open Chrome Extensions Page**
   - Go to `chrome://extensions/`
   - Or: Menu (⋮) → Extensions → Manage Extensions

2. **Enable Developer Mode**
   - Toggle "Developer mode" switch in the top right

3. **Load the Extension**
   - Click "Load unpacked"
   - Navigate to: `frontend/public/linkedin-cookie-capture-extension/`
   - Click "Select Folder"

4. **Add Icons**
   - You'll need to add icon files (icon16.png, icon48.png, icon128.png)
   - Or create simple 16x16, 48x48, and 128x128 pixel images
   - Place them in the extension folder

## How to Use

1. **Log into LinkedIn** in your browser
2. **Click the extension icon** in your Chrome toolbar
3. **Click "Capture Session"** button
4. Your session will be automatically saved to your Lead Hunter account

## How It Works

- The extension captures all cookies from your LinkedIn session
- These cookies are saved in the database
- When you scrape LinkedIn, the system uses these fresh cookies
- **No more manual login needed!**

## Notes

- Make sure you're logged into LinkedIn before capturing
- The extension only captures cookies, it doesn't log you in
- Sessions expire after 30 days (LinkedIn's default)

