// Content script that runs on LinkedIn pages

console.log('LinkedIn Cookie Capture - Content script loaded');

// Monitor page navigation to detect login
let previousUrl = window.location.href;

new MutationObserver(() => {
  const currentUrl = window.location.href;
  if (currentUrl !== previousUrl) {
    previousUrl = currentUrl;
    
    // Check if user navigated to a logged-in page
    if (!currentUrl.includes('/login') && !currentUrl.includes('/uas/login')) {
      console.log('LinkedIn page detected:', currentUrl);
      
      // Send message to background script
      chrome.runtime.sendMessage({
        action: 'pageChange',
        url: currentUrl
      });
    }
  }
}).observe(document, { subtree: true, childList: true });

