// Background service worker for LinkedIn Cookie Capture Extension

// Listen for extension installation
chrome.runtime.onInstalled.addListener(() => {
  console.log('LinkedIn Cookie Capture Extension installed');
});

// Listen for messages from content script or popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'checkCookies') {
    chrome.cookies.getAll({ domain: '.linkedin.com' }, (cookies) => {
      sendResponse({ cookieCount: cookies?.length || 0, cookies: cookies });
    });
    return true; // Keep the channel open for async response
  }
});

// Listen for tab updates to check if user navigates to LinkedIn
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url && tab.url.includes('linkedin.com')) {
    console.log('User is on LinkedIn:', tab.url);
  }
});

