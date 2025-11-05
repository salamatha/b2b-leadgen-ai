// Add event listeners
document.getElementById('setUserIdBtn').addEventListener('click', () => setUserId());
document.getElementById('captureBtn').addEventListener('click', () => captureSession());

// Check if user is logged into LinkedIn
chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
  const currentTab = tabs[0];
  
  if (currentTab.url && currentTab.url.includes('linkedin.com')) {
    checkLoginStatus(currentTab.url);
  } else {
    updateStatus('not-logged-in', 'Please open LinkedIn.com in this tab');
    document.getElementById('captureBtn').disabled = true;
  }
});

// Collect cookies from multiple relevant LinkedIn origins and merge uniques
async function collectAllLinkedInCookies() {
  const urls = [
    'https://www.linkedin.com/',
    'https://linkedin.com/',
    'https://login.linkedin.com/',
    'https://www.linkedin.com/login',
    'https://www.licdn.com/',
    'https://licdn.com/'
  ];

  const domains = [
    'linkedin.com',
    '.linkedin.com',
    'www.linkedin.com',
    'login.linkedin.com',
    'licdn.com',
    '.licdn.com',
    'www.licdn.com'
  ];

  const topLevelSites = [
    'https://www.linkedin.com',
    'https://linkedin.com',
    'https://www.licdn.com',
    'https://licdn.com'
  ];

  const all = [];

  // By URL (captures httpOnly linked to specific origins)
  for (const u of urls) {
    try {
      const items = await chrome.cookies.getAll({ url: u });
      all.push(...(items || []));
    } catch (_) {}
  }

  // By domain (captures domain-wide cookies like li_at)
  for (const d of domains) {
    try {
      const items = await chrome.cookies.getAll({ domain: d });
      all.push(...(items || []));
    } catch (_) {}
  }

  // Direct probes for li_at via multiple filters
  const liAtCandidates = [];
  try { liAtCandidates.push(...(await chrome.cookies.getAll({ name: 'li_at' })) ); } catch (_) {}
  for (const u of urls) {
    try { liAtCandidates.push(...(await chrome.cookies.getAll({ url: u, name: 'li_at' })) ); } catch (_) {}
  }
  for (const d of domains) {
    try { liAtCandidates.push(...(await chrome.cookies.getAll({ domain: d, name: 'li_at' })) ); } catch (_) {}
  }
  // Partitioned variants (CHIPS)
  for (const tls of topLevelSites) {
    try { liAtCandidates.push(...(await chrome.cookies.getAll({ name: 'li_at', partitionKey: { topLevelSite: tls } })) ); } catch (_) {}
    for (const u of urls) {
      try { liAtCandidates.push(...(await chrome.cookies.getAll({ url: u, name: 'li_at', partitionKey: { topLevelSite: tls } })) ); } catch (_) {}
    }
    for (const d of domains) {
      try { liAtCandidates.push(...(await chrome.cookies.getAll({ domain: d, name: 'li_at', partitionKey: { topLevelSite: tls } })) ); } catch (_) {}
    }
  }
  all.push(...liAtCandidates);

  // De-duplicate by name+domain+path (and include partition info if present)
  const key = (c) => `${c.name}|${c.domain}|${c.path}|${c.partitionKey ? JSON.stringify(c.partitionKey) : ''}`;
  const seen = new Set();
  const merged = [];
  for (const c of all) {
    const k = key(c);
    if (!seen.has(k)) {
      seen.add(k);
      merged.push(c);
    }
  }

  return merged;
}

function setUserId() {
  const userId = prompt('Enter your User ID (UUID):');
  if (userId) {
    chrome.storage.local.set({ userId: userId }, () => {
      updateStatus('logged-in', '✓ User ID saved!');
      setTimeout(() => {
        chrome.tabs.query({ active: true, currentWindow: true }, checkLoginStatus);
      }, 1000);
    });
  }
}

async function checkLoginStatus() {
  const all = await collectAllLinkedInCookies();
  const liAt = all.find(c => c.name === 'li_at');
  console.log('LinkedIn cookies (merged) found:', all.length);
  console.log('Cookie names:', all.map(c => c.name));
  console.log('li_at cookie present:', !!liAt, liAt ? { domain: liAt.domain, path: liAt.path, partitionKey: liAt.partitionKey } : 'not found');

  const hasAuthCookie = !!liAt;

  const msg = hasAuthCookie
    ? `✓ Logged in (${all.length} cookies) • li_at: present`
    : (all.length > 0
        ? `Logged in detected (${all.length} cookies) • li_at: missing`
        : `Please log into LinkedIn first (${all.length} cookies)`);

  updateStatus(hasAuthCookie ? 'logged-in' : 'not-logged-in', msg);
  document.getElementById('captureBtn').disabled = !hasAuthCookie;
}

function updateStatus(className, message) {
  const statusEl = document.getElementById('status');
  statusEl.className = `status ${className}`;
  statusEl.textContent = message;
}

async function captureSession() {
  const button = document.getElementById('captureBtn');
  button.disabled = true;
  button.textContent = 'Capturing...';
  
  try {
    // Get all LinkedIn cookies across domains (linkedin.com, licdn.com)
    const cookies = await collectAllLinkedInCookies();
    
    // Get current tab
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    
    // Create storage state object (similar to Playwright format)
    const storageState = {
      cookies: cookies.map(cookie => ({
        name: cookie.name,
        value: cookie.value,
        domain: cookie.domain,
        path: cookie.path,
        expires: cookie.expirationDate || -1,
        httpOnly: cookie.httpOnly,
        secure: cookie.secure,
        sameSite: cookie.sameSite === 'no_restriction' ? 'None' :
                  cookie.sameSite === 'lax' ? 'Lax' : 'Strict'
      })),
      origins: [{
        origin: 'https://www.linkedin.com',
        localStorage: []
      }]
    };
    
    // Get user ID from Chrome storage (set by content script or popup)
    const userData = await new Promise((resolve) => {
      chrome.storage.local.get(['userId'], resolve);
    });
    
    // Send to backend
    console.log('Sending to backend:', {
      url: 'http://localhost:3000/api/linkedin/save-session',
      userId: userData.userId,
      cookies: cookies.length
    });
    
    const response = await fetch('http://localhost:3000/api/linkedin/save-session', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': userData.userId || ''
      },
      body: JSON.stringify({
        storageState: storageState,
        sessionName: `LinkedIn Session ${new Date().toLocaleString()}`,
        source: 'browser-extension'
      })
    });
    
    console.log('Response status:', response.status);
    
    const result = await response.json();
    
    if (response.ok) {
      updateStatus('logged-in', '✓ Session captured successfully!');
      button.textContent = 'Session Saved';
      setTimeout(() => {
        updateStatus('logged-in', `✓ Session saved: ${result.sessionName || 'Default'}`);
        button.disabled = false;
        button.textContent = 'Capture Session';
      }, 2000);
    } else {
      throw new Error(result.error || 'Failed to save session');
    }
  } catch (error) {
    console.error('Error capturing session:', error);
    updateStatus('not-logged-in', `Error: ${error.message}`);
    button.disabled = false;
    button.textContent = 'Capture Session';
  }
}

