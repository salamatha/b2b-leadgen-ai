async function get(key){ return (await chrome.storage.local.get(key))[key]; }

chrome.runtime.onMessage.addListener(async (msg, sender, sendResponse) => {
  if (msg.type !== 'SCRAPED_RESULTS') return;

  const API_BASE = await get('API_BASE');
  const EXT_TOKEN = await get('EXT_TOKEN');
  if (!API_BASE || !EXT_TOKEN) {
    console.warn('Missing API_BASE or EXT_TOKEN');
    return;
  }

  try {
    await fetch(`${API_BASE}/api/linkedin/ingest-extension`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-extension-token': EXT_TOKEN
      },
      body: JSON.stringify(msg.payload)
    });
  } catch (e) {
    console.error('Ingest failed', e);
  }
});

