async function get(key){ return (await chrome.storage.local.get(key))[key]; }
async function set(obj){ return chrome.storage.local.set(obj); }

(async () => {
  const apiBaseEl = document.getElementById('apiBase');
  const tokenEl = document.getElementById('token');
  const statusEl = document.getElementById('status');

  apiBaseEl.value = (await get('API_BASE')) || 'http://localhost:3000';
  tokenEl.value   = (await get('EXT_TOKEN')) || '';

  document.getElementById('save').onclick = async () => {
    await set({ API_BASE: apiBaseEl.value.trim(), EXT_TOKEN: tokenEl.value.trim() });
    statusEl.textContent = 'Saved ✓';
    setTimeout(()=> statusEl.textContent = '', 1500);
  };

  document.getElementById('capture').onclick = async () => {
    statusEl.textContent = 'Capturing…';
    chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
      chrome.tabs.sendMessage(tabs[0].id, { type: 'CAPTURE_NOW' });
    });
  };
})();

