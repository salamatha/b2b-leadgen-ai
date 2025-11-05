import type { NextApiRequest, NextApiResponse } from "next";
import puppeteer from 'puppeteer-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';

// Configure stealth plugin for PhantomBuster-like behavior
puppeteer.use(StealthPlugin());

type ScrapeRequest = {
  url: string;
  threadId: string;
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ error: `Method ${req.method} not allowed` });
  }

  try {
    const userIdHeader = (req.headers['x-user-id'] as string) || '';
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userIdHeader);
    if (!isUuid) return res.status(400).json({ error: 'x-user-id header (UUID) is required' });

    const { url, threadId }: ScrapeRequest = req.body || {};
    
    if (!url) return res.status(400).json({ error: 'URL is required' });
    if (!threadId) return res.status(400).json({ error: 'threadId is required' });

    // Fetch the saved form to get the selected session ID
    const { database } = await import('../../../lib/database');
    const formResult = await database.query(
      `SELECT selected_session_id, title FROM hunter_forms WHERE user_id = $1 AND thread_id = $2 LIMIT 1`,
      [userIdHeader, threadId]
    );

    if (!formResult.rows || formResult.rows.length === 0) {
      return res.status(404).json({ error: 'Form not found' });
    }

    const selectedSessionId = formResult.rows[0].selected_session_id;
    const formTitle = formResult.rows[0].title;
    
    console.log(`[Scrape] Form found: ${formTitle}, Selected Session ID: ${selectedSessionId}`);
    
    if (!selectedSessionId) {
      return res.status(400).json({ error: 'No LinkedIn session selected for this form. Please select a LinkedIn session in the Lead Hunter form.' });
    }

    // Fetch the LinkedIn session storage state
    const sessionResult = await database.query(
      `SELECT id, session_name, storage_state, session_status FROM linkedin_sessions WHERE id = $1 AND user_id = $2 LIMIT 1`,
      [selectedSessionId, userIdHeader]
    );

    if (!sessionResult.rows || sessionResult.rows.length === 0) {
      return res.status(404).json({ error: `LinkedIn session not found. Session ID: ${selectedSessionId}` });
    }

    const sessionData = sessionResult.rows[0];
    console.log(`[Scrape] Session found: ${sessionData.session_name}, Status: ${sessionData.session_status}`);

    if (sessionData.session_status !== 'active') {
      return res.status(400).json({ error: `LinkedIn session is ${sessionData.session_status}. Please use an active session.` });
    }

    const storageStateRaw = sessionData.storage_state;
    if (!storageStateRaw) {
      return res.status(400).json({ error: 'LinkedIn session has no storage state. Please re-authenticate.' });
    }

    // Parse storage state if it's a string
    let storageState;
    try {
      storageState = typeof storageStateRaw === 'string' ? JSON.parse(storageStateRaw) : storageStateRaw;
      
      // Validate storage state structure
      if (!storageState || typeof storageState !== 'object') {
        throw new Error('Invalid storage state format');
      }
      
      console.log(`[Scrape] Storage state loaded successfully. Cookies: ${storageState.cookies?.length || 0}`);
    } catch (parseError) {
      console.error('[Scrape] Failed to parse storage state:', parseError);
      return res.status(400).json({ error: 'LinkedIn session storage state is invalid. Please re-authenticate.' });
    }

    // Detect the type of search from URL
    const root = detectRoot(url);
    
    // Use Playwright to scrape with the authenticated session
    const results = await scrapeLinkedInResults(url, storageState, root, selectedSessionId);

    res.status(200).json({ 
      success: true, 
      results,
      root,
      count: results.length
    });
  } catch (e: any) {
    console.error('Scrape LinkedIn failed:', e);
    res.status(500).json({ error: e?.message || 'Internal error' });
  }
}

function detectRoot(url: string): 'companies' | 'people' | 'jobs' | 'posts' | 'unknown' {
  if (url.includes('/search/results/companies/')) return 'companies';
  if (url.includes('/search/results/people/')) return 'people';
  if (url.includes('/jobs/search')) return 'jobs';
  if (url.includes('/search/results/content/')) return 'posts';
  return 'unknown';
}

async function scrapeLinkedInResults(url: string, storageState: any, root: string, sessionId?: string) {
  let browser;
  try {
    console.log(`[Scrape] Starting PhantomBuster-like scraping for ${root}`);
    console.log(`[Scrape] URL: ${url}`);

    // Use fixed Windows Chrome user agent (PhantomBuster-style - consistent fingerprint)
    // Fixed UA ensures consistent behavior and prevents mobile redirects
    const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
    console.log(`[Scrape] Using User Agent: ${ua.substring(0, 50)}...`);

    // Launch Chrome with advanced PhantomBuster-like stealth configuration
    browser = await puppeteer.launch({
      executablePath: undefined, // Use bundled Chrome
      headless: true, // Run in background (no visible browser window)
      defaultViewport: null, // Full screen
      ignoreDefaultArgs: ['--enable-automation'],
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-blink-features=AutomationControlled',
        '--disable-features=VizDisplayCompositor,IsolateOrigins,site-per-process',
        '--start-maximized',
        '--window-size=1920,1080',
        '--lang=en-US',
        '--disable-background-networking',
        '--disable-background-timer-throttling',
        '--disable-backgrounding-occluded-windows',
        '--disable-breakpad',
        '--disable-client-side-phishing-detection',
        '--disable-component-extensions-with-background-pages',
        '--disable-default-apps',
        '--disable-domain-reliability',
        '--disable-features=TranslateUI',
        '--disable-hang-monitor',
        '--disable-ipc-flooding-protection',
        '--disable-popup-blocking',
        '--disable-prompt-on-repost',
        '--disable-renderer-backgrounding',
        '--disable-sync',
        '--disable-translate',
        '--disable-web-resources',
        '--metrics-recording-only',
        '--no-first-run',
        '--no-default-browser-check',
        '--safebrowsing-disable-auto-update',
        '--password-store=basic',
        '--use-mock-keychain',
        '--disable-extensions-except',
        '--disable-plugins-discovery',
        '--disable-preconnect',
        '--disable-print-preview',
        '--disable-speech-api',
        '--hide-scrollbars',
        '--mute-audio',
        '--no-zygote',
        '--disable-gpu-sandbox',
        '--disable-software-rasterizer',
        '--disable-background-timer-throttling',
        '--disable-renderer-backgrounding',
        '--disable-backgrounding-occluded-windows',
        '--disable-field-trial-config',
        '--disable-back-forward-cache',
        '--disable-ipc-flooding-protection',
        '--force-prefers-reduced-motion',
        '--disable-hang-monitor',
        '--disable-prompt-on-repost',
        '--disable-domain-reliability',
        '--disable-features=TranslateUI',
        '--disable-component-extensions-with-background-pages',
        '--disable-default-apps',
        '--disable-background-networking',
        '--disable-background-timer-throttling',
        '--disable-backgrounding-occluded-windows',
        '--disable-breakpad',
        '--disable-client-side-phishing-detection',
        '--disable-component-extensions-with-background-pages',
        '--disable-default-apps',
        '--disable-domain-reliability',
        '--disable-features=TranslateUI',
        '--disable-hang-monitor',
        '--disable-ipc-flooding-protection',
        '--disable-popup-blocking',
        '--disable-prompt-on-repost',
        '--disable-renderer-backgrounding',
        '--disable-sync',
        '--disable-translate',
        '--disable-web-resources',
        '--metrics-recording-only',
        '--no-first-run',
        '--no-default-browser-check',
        '--safebrowsing-disable-auto-update',
        '--password-store=basic',
        '--use-mock-keychain',
      ]
    });

    const page = await browser.newPage();

    // Set realistic user agent
    await page.setUserAgent(ua);

    // Set realistic viewport and device metrics - MUST be desktop to prevent mobile redirect
    await page.setViewport({
      width: 1920,
      height: 1080,
      deviceScaleFactor: 1,
      hasTouch: false,
      isLandscape: true,
      isMobile: false,
    });

    // Force desktop mode by overriding mobile detection - MORE AGGRESSIVE
    await page.evaluateOnNewDocument(() => {
      // Override ALL mobile detection signals
      Object.defineProperty(navigator, 'userAgent', {
        get: () => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        configurable: true
      });
      
      // Force desktop maxTouchPoints (tells LinkedIn this is NOT a touch device)
      Object.defineProperty(navigator, 'maxTouchPoints', {
        get: () => 0,
        configurable: true
      });
      
      // Force desktop hardwareConcurrency
      Object.defineProperty(navigator, 'hardwareConcurrency', {
        get: () => 8,
        configurable: true
      });
      
      // Force desktop platform
      Object.defineProperty(navigator, 'platform', {
        get: () => 'Win32',
        configurable: true
      });
      
      // Mock window.screen to force desktop dimensions
      const originalScreen = Object.getOwnPropertyDescriptor(window, 'screen') || {};
      Object.defineProperty(window, 'screen', {
        get: () => ({
          ...originalScreen.value,
          width: 1920,
          height: 1080,
          availWidth: 1920,
          availHeight: 1040,
          colorDepth: 24,
          pixelDepth: 24
        }),
        configurable: true
      });
      
      // Override window.innerWidth/Height to force desktop
      Object.defineProperty(window, 'innerWidth', {
        get: () => 1920,
        configurable: true
      });
      
      Object.defineProperty(window, 'innerHeight', {
        get: () => 1080,
        configurable: true
      });
      
      Object.defineProperty(window, 'outerWidth', {
        get: () => 1920,
        configurable: true
      });
      
      Object.defineProperty(window, 'outerHeight', {
        get: () => 1080,
        configurable: true
      });
    });

    // Use CDP (Chrome DevTools Protocol) to force desktop mode - MOST RELIABLE METHOD
    const client = await page.target().createCDPSession();
    await client.send('Network.enable');
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 1920,
      height: 1080,
      deviceScaleFactor: 1,
      mobile: false,
      screenWidth: 1920,
      screenHeight: 1080,
    });
    await client.send('Network.setUserAgentOverride', {
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      acceptLanguage: 'en-US,en;q=0.9',
      platform: 'Windows'
    });
    // Block mobile user agents completely at CDP level
    await client.send('Network.setBypassServiceWorker', { bypass: true });
    
    // CRITICAL: Intercept network responses to capture LinkedIn API data (PhantomBuster-style)
    // LinkedIn loads results via XHR/fetch APIs, not just DOM
    const apiResponses: string[] = [];
    client.on('Network.responseReceived', async (event) => {
      try {
        const response = event.response;
        const url = response.url;
        
        // Capture LinkedIn search API responses
        if (url.includes('/voyager/api/search') || 
            url.includes('/voyager/api/graphql') ||
            url.includes('collectionResponse') ||
            url.includes('search/results')) {
          
          try {
            const responseBody = await client.send('Network.getResponseBody', { requestId: event.requestId });
            if (responseBody.body) {
              apiResponses.push(responseBody.body);
              console.log(`[Scrape] 📡 Captured API response from: ${url.substring(0, 100)}`);
            }
          } catch (e) {
            // Some responses may not be available (CORS, binary, etc.)
          }
        }
      } catch (e) {
        // Ignore errors in response interception
      }
    });

    // Intercept redirects to prevent mobile URLs - only main-frame navigations, with a retry cap
    let mobileRedirectRewrites = 0;
    let stopMobileRewrite = false;
    let forcedDesktopOnceOnFrame = false;
    await page.setRequestInterception(true);
    page.on('request', (request) => {
      try {
        if (stopMobileRewrite) {
          try { request.continue(); } catch (_) {}
          return;
        }
        const url = request.url();
        const isMainFrameNav = request.isNavigationRequest() && request.frame() === page.mainFrame();
        const shouldRewriteMobile = isMainFrameNav && url.includes('/m/') && mobileRedirectRewrites < 3;
        const shouldNormalizeFlagship = isMainFrameNav && url.includes('/flagship-web/search/') && mobileRedirectRewrites < 3;
        if ((shouldRewriteMobile || shouldNormalizeFlagship) && mobileRedirectRewrites < 3) {
          mobileRedirectRewrites += 1;
          let desktopUrl = url.replace('/m/', '/');
          desktopUrl = desktopUrl.replace('/flagship-web/search/', '/search/');
          console.log(`[Scrape] BLOCKING mobile redirect: ${url}`);
          console.log(`[Scrape] Using desktop instead: ${desktopUrl}`);
          try { request.continue({ url: desktopUrl }); } catch (_) {}
          return;
        }
      } catch (_) {
        // no-op
      }
      try { request.continue(); } catch (_) {}
    });
    page.on('framenavigated', async (frame) => {
      try {
        if (frame === page.mainFrame()) {
          const fUrl = frame.url();
          // If mobile path sneaks in, force desktop immediately
          if (!forcedDesktopOnceOnFrame && fUrl.includes('/m/')) {
            const forceDesktop = fUrl.replace('/m/', '/').replace('/flagship-web/search/', '/search/');
            console.log(`[Scrape] Frame navigated to mobile, forcing desktop: ${forceDesktop}`);
            forcedDesktopOnceOnFrame = true;
            try { await page.goto(forceDesktop, { waitUntil: 'domcontentloaded', timeout: 60000 }); } catch (_) {}
          }
          if (fUrl.includes('https://www.linkedin.com/search/')) {
            // We are on desktop search – stop rewriting but keep interception on to avoid races
            stopMobileRewrite = true;
          }
        }
      } catch (_) {
        // ignore
      }
    });

            // Sophisticated request header randomization
            const headerVariations: Record<string, string>[] = [
              {
                'Accept-Language': 'en-US,en;q=0.9',
                'Accept-Encoding': 'gzip, deflate, br',
                'User-Agent': ua,
                'Connection': 'keep-alive',
                'Upgrade-Insecure-Requests': '1',
                'Sec-Fetch-Dest': 'document',
                'Sec-Fetch-Mode': 'navigate',
                'Sec-Fetch-Site': 'none',
                'Sec-Fetch-User': '?1',
                'Cache-Control': 'max-age=0',
                'DNT': '1'
              },
              {
                'Accept-Language': 'en-US,en;q=0.9,en-GB;q=0.8',
                'Accept-Encoding': 'gzip, deflate, br',
                'User-Agent': ua,
                'Connection': 'keep-alive',
                'Upgrade-Insecure-Requests': '1',
                'Sec-Fetch-Dest': 'document',
                'Sec-Fetch-Mode': 'navigate',
                'Sec-Fetch-Site': 'none',
                'Sec-Fetch-User': '?1',
                'Cache-Control': 'no-cache',
                'DNT': '1'
              },
              {
                'Accept-Language': 'en-US,en;q=0.9',
                'Accept-Encoding': 'gzip, deflate, br',
                'User-Agent': ua,
                'Connection': 'keep-alive',
                'Upgrade-Insecure-Requests': '1',
                'Sec-Fetch-Dest': 'document',
                'Sec-Fetch-Mode': 'navigate',
                'Sec-Fetch-Site': 'cross-site',
                'Sec-Fetch-User': '?1',
                'Cache-Control': 'max-age=0',
                'DNT': '0'
              }
            ];
            
            const selectedHeaders = headerVariations[Math.floor(Math.random() * headerVariations.length)];
            await page.setExtraHTTPHeaders(selectedHeaders);

            // Set realistic referrer with randomization
            const referrerSources = [
              'https://www.google.com/',
              'https://www.google.com/search?q=',
              'https://www.bing.com/',
              'https://duckduckgo.com/',
              ''
            ];
            
            const selectedReferrer = referrerSources[Math.floor(Math.random() * referrerSources.length)];
            
            await page.evaluateOnNewDocument(() => {
              Object.defineProperty(document, 'referrer', {
                get: () => selectedReferrer
              });
            });

            // Add realistic page load timing
            await page.evaluateOnNewDocument(() => {
              // Mock realistic page load events
              const originalAddEventListener = EventTarget.prototype.addEventListener;
              EventTarget.prototype.addEventListener = function(type: string, listener: any, options?: any) {
                if (type === 'load' || type === 'DOMContentLoaded') {
                  // Add realistic delay to page load events
                  setTimeout(() => {
                    if (typeof listener === 'function') {
                      listener.call(this, new Event(type));
                    }
                  }, Math.random() * 100 + 50);
                  return;
                }
                return originalAddEventListener.call(this, type, listener, options);
              };
            });

            // Ultra-advanced detection evasion techniques
            console.log(`[Scrape] Implementing ultra-advanced detection evasion...`);
            
            // Override common detection methods
            await page.evaluateOnNewDocument(() => {
              // Override common automation detection methods
              const originalAddEventListener = EventTarget.prototype.addEventListener;
              EventTarget.prototype.addEventListener = function(type: string, listener: any, options?: any) {
                // Block automation-related event listeners
                if (type === 'beforeunload' || type === 'unload') {
                  return;
                }
                return originalAddEventListener.call(this, type, listener, options);
              };

              // Override common automation properties
              Object.defineProperty(window, 'outerHeight', { get: () => window.innerHeight });
              Object.defineProperty(window, 'outerWidth', { get: () => window.innerWidth });

              // Mock realistic mouse events
              let mouseX = 0, mouseY = 0;
              document.addEventListener('mousemove', (e) => {
                mouseX = e.clientX;
                mouseY = e.clientY;
              });

              // Override getBoundingClientRect to add realistic variations
              const originalGetBoundingClientRect = Element.prototype.getBoundingClientRect;
              Element.prototype.getBoundingClientRect = function() {
                const rect = originalGetBoundingClientRect.call(this);
                return {
                  ...rect,
                  x: rect.x + (Math.random() - 0.5) * 0.1,
                  y: rect.y + (Math.random() - 0.5) * 0.1,
                  width: rect.width + (Math.random() - 0.5) * 0.1,
                  height: rect.height + (Math.random() - 0.5) * 0.1
                };
              };

              // Override common automation detection APIs
              if ((window as any).chrome && (window as any).chrome.runtime) {
                (window as any).chrome.runtime.onConnect = undefined;
                (window as any).chrome.runtime.onMessage = undefined;
              }

              // Mock realistic performance timing
              const originalNow = performance.now;
              performance.now = function() {
                return originalNow.call(this) + (Math.random() - 0.5) * 0.1;
              };

              // Override common automation detection methods
              const originalQuerySelector = Document.prototype.querySelector;
              Document.prototype.querySelector = function(selector: string) {
                // Add slight delay to simulate human behavior
                const result = originalQuerySelector.call(this, selector);
                return result;
              };

              // Mock realistic scroll behavior
              let scrollPosition = 0;
              const originalScrollTo = window.scrollTo;
              window.scrollTo = function(...args: any[]) {
                if (args.length === 2 && typeof args[0] === 'number' && typeof args[1] === 'number') {
                  scrollPosition = args[1];
                  // @ts-ignore - TypeScript spread issue with scrollTo
                  return originalScrollTo.apply(this, args);
                } else if (args.length === 1 && typeof args[0] === 'object') {
                  // @ts-ignore - TypeScript spread issue with scrollTo
                  return originalScrollTo.apply(this, args);
                }
              };

              // Add realistic focus/blur events
              document.addEventListener('visibilitychange', () => {
                // Simulate realistic visibility changes
              });

              // Mock realistic touch events (even on desktop)
              Object.defineProperty(navigator, 'maxTouchPoints', {
                get: () => Math.random() > 0.8 ? 10 : 0
              });

              // Override common automation detection properties
              Object.defineProperty(document, 'hidden', { get: () => false });
              Object.defineProperty(document, 'visibilityState', { get: () => 'visible' });

              // Mock realistic timing functions
              const originalSetTimeout = window.setTimeout;
              // @ts-ignore - TypeScript spread issue with setTimeout
              window.setTimeout = function(...args: any[]) {
                const jitter = (Math.random() - 0.5) * 10;
                if (args.length >= 2 && typeof args[1] === 'number') {
                  args[1] = args[1] + jitter;
                }
                // @ts-ignore - TypeScript spread issue with setTimeout
                return originalSetTimeout.apply(this, args);
              };

              // Override common automation detection methods
              const originalFetch = window.fetch;
              window.fetch = function(input: any, init?: any) {
                // Add realistic headers to requests
                if (init && init.headers) {
                  init.headers['X-Requested-With'] = 'XMLHttpRequest';
                }
                return originalFetch.call(this, input, init);
              };

              // Enhanced chrome object mocking
              (window as any).chrome = {
                runtime: {
                  onConnect: undefined,
                  onMessage: undefined,
                  connect: () => {},
                  sendMessage: () => {},
                  getManifest: () => ({ name: 'Chrome', version: '120.0.6099.109' })
                },
                loadTimes: function() {
                  return {
                    requestTime: Date.now() - Math.random() * 1000,
                    startLoadTime: Date.now() - Math.random() * 500,
                    commitLoadTime: Date.now() - Math.random() * 200,
                    finishDocumentLoadTime: Date.now() - Math.random() * 100,
                    finishLoadTime: Date.now() - Math.random() * 50,
                    firstPaintTime: Date.now() - Math.random() * 300,
                    firstPaintAfterLoadTime: 0,
                    navigationType: 'navigate'
                  };
                },
                csi: function() {
                  return {
                    pageT: Date.now() - Math.random() * 2000,
                    startE: Date.now() - Math.random() * 1500,
                    tran: Math.floor(Math.random() * 20)
                  };
                },
                app: {
                  isInstalled: false,
                  InstallState: { DISABLED: 'disabled', INSTALLED: 'installed', NOT_INSTALLED: 'not_installed' },
                  RunningState: { CANNOT_RUN: 'cannot_run', READY_TO_RUN: 'ready_to_run', RUNNING: 'running' }
                }
              };

              // Enhanced plugins mocking with realistic data
              Object.defineProperty(navigator, 'plugins', {
                get: () => {
                  const plugins = [
                    { name: 'Chrome PDF Plugin', filename: 'internal-pdf-viewer', description: 'Portable Document Format' },
                    { name: 'Chrome PDF Viewer', filename: 'mhjfbmdgcfjbbpaeojofohoefgiehjai', description: 'Portable Document Format' },
                    { name: 'Native Client', filename: 'internal-nacl-plugin', description: 'Native Client Executable' }
                  ];
                  return plugins;
                },
              });

              // Enhanced languages with realistic variations
              Object.defineProperty(navigator, 'languages', {
                get: () => {
                  const variations = [
                    ['en-US', 'en'],
                    ['en-US', 'en', 'es'],
                    ['en-US', 'en', 'fr'],
                    ['en-US', 'en', 'de']
                  ];
                  return variations[Math.floor(Math.random() * variations.length)];
                },
              });

              // Enhanced permissions mocking
              const originalQuery = window.navigator.permissions.query;
              window.navigator.permissions.query = (parameters) => {
                const responses = {
                  'notifications': { state: 'default', name: 'notifications' },
                  'geolocation': { state: 'prompt', name: 'geolocation' },
                  'camera': { state: 'prompt', name: 'camera' },
                  'microphone': { state: 'prompt', name: 'microphone' }
                };
                
                const response = responses[parameters.name as keyof typeof responses] || { state: 'granted', name: parameters.name };
                
                return Promise.resolve({
                  ...response,
                  onchange: null,
                  addEventListener: () => {},
                  removeEventListener: () => {},
                  dispatchEvent: () => false
                } as PermissionStatus);
              };

              // Enhanced screen properties with realistic variations
              const screenVariations = [
                { width: 1920, height: 1080, availWidth: 1920, availHeight: 1040, colorDepth: 24 },
                { width: 1366, height: 768, availWidth: 1366, availHeight: 728, colorDepth: 24 },
                { width: 1440, height: 900, availWidth: 1440, availHeight: 860, colorDepth: 24 },
                { width: 1536, height: 864, availWidth: 1536, availHeight: 824, colorDepth: 24 }
              ];
              const screenConfig = screenVariations[Math.floor(Math.random() * screenVariations.length)];
              
              Object.defineProperty(screen, 'width', { get: () => screenConfig.width });
              Object.defineProperty(screen, 'height', { get: () => screenConfig.height });
              Object.defineProperty(screen, 'availWidth', { get: () => screenConfig.availWidth });
              Object.defineProperty(screen, 'availHeight', { get: () => screenConfig.availHeight });
              Object.defineProperty(screen, 'colorDepth', { get: () => screenConfig.colorDepth });

              // Enhanced timezone with realistic variations
              const timezones = ['America/New_York', 'America/Los_Angeles', 'America/Chicago', 'Europe/London', 'Europe/Paris'];
              const selectedTimezone = timezones[Math.floor(Math.random() * timezones.length)];
              
              Object.defineProperty(Intl.DateTimeFormat.prototype, 'resolvedOptions', {
                value: function() {
                  return { timeZone: selectedTimezone };
                }
              });

              // Enhanced geolocation mocking
              Object.defineProperty(navigator, 'geolocation', {
                get: () => ({
                  getCurrentPosition: (success: any, error: any) => {
                    setTimeout(() => {
                      if (success) {
                        success({
                          coords: {
                            latitude: 40.7128 + (Math.random() - 0.5) * 0.1,
                            longitude: -74.0060 + (Math.random() - 0.5) * 0.1,
                            accuracy: 20 + Math.random() * 30,
                            altitude: null,
                            altitudeAccuracy: null,
                            heading: null,
                            speed: null
                          },
                          timestamp: Date.now()
                        });
                      }
                    }, 100 + Math.random() * 200);
                  },
                  watchPosition: () => Math.floor(Math.random() * 1000),
                  clearWatch: () => {}
                })
              });

              // Enhanced battery API with realistic variations
              Object.defineProperty(navigator, 'getBattery', {
                get: () => () => Promise.resolve({
                  charging: Math.random() > 0.3,
                  chargingTime: Math.random() > 0.3 ? Math.floor(Math.random() * 3600) : Infinity,
                  dischargingTime: Math.random() > 0.3 ? Math.floor(Math.random() * 7200) : Infinity,
                  level: 0.2 + Math.random() * 0.8
                })
              });

              // Enhanced connection with realistic variations
              Object.defineProperty(navigator, 'connection', {
                get: () => {
                  const connectionTypes = ['4g', '3g', 'wifi'];
                  const selectedType = connectionTypes[Math.floor(Math.random() * connectionTypes.length)];
                  
                  return {
                    effectiveType: selectedType,
                    rtt: selectedType === '4g' ? 50 + Math.random() * 50 : 100 + Math.random() * 100,
                    downlink: selectedType === '4g' ? 10 + Math.random() * 5 : 5 + Math.random() * 3,
                    saveData: Math.random() > 0.8
                  };
                }
              });

              // Enhanced device memory with realistic variations
              Object.defineProperty(navigator, 'deviceMemory', {
                get: () => {
                  const memoryOptions = [4, 8, 16, 32];
                  return memoryOptions[Math.floor(Math.random() * memoryOptions.length)];
                }
              });

              // Enhanced hardware concurrency with realistic variations
              Object.defineProperty(navigator, 'hardwareConcurrency', {
                get: () => {
                  const coreOptions = [4, 6, 8, 12, 16];
                  return coreOptions[Math.floor(Math.random() * coreOptions.length)];
                }
              });

              // Enhanced max touch points
              Object.defineProperty(navigator, 'maxTouchPoints', {
                get: () => Math.random() > 0.7 ? 10 : 0
              });

              // Canvas fingerprinting evasion
              const originalToDataURL = HTMLCanvasElement.prototype.toDataURL;
              HTMLCanvasElement.prototype.toDataURL = function(type?: string, quality?: any) {
                const context = this.getContext('2d');
                if (context) {
                  // Add subtle noise to canvas fingerprint
                  const imageData = context.getImageData(0, 0, this.width, this.height);
                  for (let i = 0; i < imageData.data.length; i += 4) {
                    imageData.data[i] = Math.min(255, imageData.data[i] + Math.floor(Math.random() * 3) - 1);
                    imageData.data[i + 1] = Math.min(255, imageData.data[i + 1] + Math.floor(Math.random() * 3) - 1);
                    imageData.data[i + 2] = Math.min(255, imageData.data[i + 2] + Math.floor(Math.random() * 3) - 1);
                  }
                  context.putImageData(imageData, 0, 0);
                }
                return originalToDataURL.call(this, type, quality);
              };

              // WebGL fingerprinting evasion
              const originalGetParameter = WebGLRenderingContext.prototype.getParameter;
              WebGLRenderingContext.prototype.getParameter = function(parameter: number) {
                if (parameter === 37445) { // UNMASKED_VENDOR_WEBGL
                  return 'Intel Inc.';
                }
                if (parameter === 37446) { // UNMASKED_RENDERER_WEBGL
                  return 'Intel Iris OpenGL Engine';
                }
                return originalGetParameter.call(this, parameter);
              };

              // Enhanced Date randomization with more sophisticated patterns
              const originalDate = Date;
              (window as any).Date = class extends originalDate {
                constructor(...args: any[]) {
                  if (args.length === 0) {
                    // Add realistic time drift
                    const drift = (Math.random() - 0.5) * 200;
                    super(originalDate.now() + drift);
                  } else {
                    // @ts-ignore - TypeScript spread issue with Date constructor
                    super(...args);
                  }
                }
                
                static now() {
                  return originalDate.now() + (Math.random() - 0.5) * 100;
                }
              };

              // Audio context fingerprinting evasion
              const originalCreateAnalyser = AudioContext.prototype.createAnalyser;
              AudioContext.prototype.createAnalyser = function() {
                const analyser = originalCreateAnalyser.call(this);
                const originalGetFloatFrequencyData = analyser.getFloatFrequencyData;
                analyser.getFloatFrequencyData = function(array: any) {
                  originalGetFloatFrequencyData.call(this, array);
                  // Add subtle noise to audio fingerprint
                  for (let i = 0; i < array.length; i++) {
                    array[i] += (Math.random() - 0.5) * 0.001;
                  }
                };
                return analyser;
              };
            });

            // Restore cookies from storage state with per-domain handling
            if (storageState.cookies && Array.isArray(storageState.cookies)) {
              console.log(`[Scrape] Setting ${storageState.cookies.length} cookies`);

              const allCookies = storageState.cookies.filter((c: any) => c && c.name && c.value);
              const byDomain: Record<string, any[]> = {};
              for (const c of allCookies) {
                const domain = (c.domain || '').replace(/^\./, '');
                if (!byDomain[domain]) byDomain[domain] = [];
                byDomain[domain].push(c);
              }

              // Helper to set cookies after ensuring we're on a matching origin
              const setFor = async (origin: string, domains: string[]) => {
                try {
                  await page.goto(origin, { waitUntil: 'domcontentloaded', timeout: 20000 });
                } catch (_) { /* ignore */ }
                const toSet: any[] = [];
                for (const d of domains) {
                  const list = byDomain[d] || [];
                  toSet.push(...list);
                }
                if (toSet.length > 0) {
                  try {
                    await page.setCookie(...toSet);
                    console.log(`[Scrape] Set ${toSet.length} cookies for ${origin}`);
                  } catch (e) {
                    console.log(`[Scrape] Failed setting cookies for ${origin}:`, e);
                  }
                }
              };

              // Group common LinkedIn domains
              const linkedinDomains = Object.keys(byDomain).filter(d => d.endsWith('linkedin.com'));
              const licdnDomains = Object.keys(byDomain).filter(d => d.endsWith('licdn.com'));

              if (linkedinDomains.length > 0) {
                await setFor('https://www.linkedin.com/', linkedinDomains);
              }
              if (licdnDomains.length > 0) {
                await setFor('https://www.licdn.com/', licdnDomains);
              }
              // Return to linkedin home to continue flow
              try { await page.goto('https://www.linkedin.com/', { waitUntil: 'domcontentloaded', timeout: 20000 }); } catch (_) {}
            }

            // Listen for page navigations to detect login redirects
            page.on('domcontentloaded', async () => {
              try {
                const currentUrl = page.url();
                if (currentUrl.includes('/login') || currentUrl.includes('/uas/login')) {
                  console.log(`[Scrape] ⚠️ LOGIN PAGE DETECTED: ${currentUrl}`);
                }
              } catch (e) {
                // Ignore navigation event errors
              }
            });

            // PhantomBuster-style session warming and gradual activity
            console.log(`[Scrape] Warming session with gradual activity patterns...`);
            
            // Step 1: Visit LinkedIn homepage first (session warming) - FORCE DESKTOP
            try {
              await page.goto('https://www.linkedin.com/?trk=guest_homepage-basic_nav-header-signin', { 
                waitUntil: 'networkidle2',
                timeout: 60000
              });
            } catch (e) {
              console.log(`[Scrape] Timeout on homepage, but continuing anyway:`, e);
              // Don't throw - just continue
            }
            
            // Check if we're on a login page after warming - FAIL IMMEDIATELY if so
            const currentUrl = await page.url();
            console.log(`[Scrape] Current URL after homepage: ${currentUrl}`);
            
            if (currentUrl.includes('/login') || currentUrl.includes('/uas/login')) {
              console.log(`[Scrape] ==========================================`);
              console.log(`[Scrape] SESSION EXPIRED - Cookies Invalid`);
              console.log(`[Scrape] ==========================================`);
              console.log(`[Scrape] Your LinkedIn session has expired.`);
              console.log(`[Scrape] Please capture a fresh session using the browser extension.`);
              console.log(`[Scrape] Instructions:`);
              console.log(`[Scrape] 1. Install the extension (see COMPLETE_SETUP.md)`);
              console.log(`[Scrape] 2. Log into LinkedIn in your browser`);
              console.log(`[Scrape] 3. Click extension icon -> "Capture Session"`);
              console.log(`[Scrape] 4. Try scraping again`);
              console.log(`[Scrape] ==========================================`);
              
              throw new Error('LinkedIn session expired. Please use the browser extension to capture a fresh session. See COMPLETE_SETUP.md for instructions.');
            }
            
            // Continue with session warming...
            
            // Step 3: Visit feed page (common user behavior)
            try {
              await page.goto('https://www.linkedin.com/feed/', { 
                waitUntil: 'networkidle2',
                timeout: 60000
              });
            } catch (e) {
              console.log(`[Scrape] Timeout on feed page, but continuing anyway:`, e);
              // Don't throw - just continue
            }
            
            // Step 4: Simulate reading feed content
            await new Promise(resolve => setTimeout(resolve, 3000 + Math.random() * 5000));
            
            // Step 5: Perform gentle scrolling on feed with more variation
            const scrollCount = 2 + Math.floor(Math.random() * 3); // 2-4 scrolls
            for (let i = 0; i < scrollCount; i++) {
              const scrollAmount = 150 + Math.random() * 250;
              const waitTime = 800 + Math.random() * 1500;
              
              await page.evaluate((amount) => window.scrollBy(0, amount), scrollAmount);
              await new Promise(resolve => setTimeout(resolve, waitTime));
              
              // Occasionally pause longer (reading behavior)
              if (Math.random() < 0.3) {
                await new Promise(resolve => setTimeout(resolve, 1000 + Math.random() * 2000));
              }
            }
            
            // Step 6: Navigate to search (gradual transition)
            console.log(`[Scrape] Gradually transitioning to search...`);
            
            // Variable delay before transition
            const transitionDelay = 1500 + Math.random() * 2500;
            await new Promise(resolve => setTimeout(resolve, transitionDelay));
            
            try {
              await page.goto('https://www.linkedin.com/search/', { 
                waitUntil: 'networkidle2',
                timeout: 60000
              });
            } catch (e) {
              console.log(`[Scrape] Timeout on search page, but continuing anyway:`, e);
              // Don't throw - just continue
            }
            
            // Step 7: Wait before proceeding to specific search with variation
            const preSearchDelay = 1500 + Math.random() * 2500;
            await new Promise(resolve => setTimeout(resolve, preSearchDelay));
            
            // Step 8: Now navigate to the actual search URL
            console.log(`[Scrape] Navigating to target search URL...`);
            
            // Try navigation with longer wait for content - FORCE DESKTOP
            // Replace mobile URLs with desktop URLs
            const desktopUrl = url
              .replace('/m/', '/')
              .replace('/flagship-web/search/', '/search/');
            console.log(`[Scrape] Navigating to desktop URL: ${desktopUrl}`);
            
            try {
              await page.goto(desktopUrl, { 
                waitUntil: 'domcontentloaded', // Changed to domcontentloaded to avoid hanging on BigPipe
                timeout: 90000 // 90 seconds
              });
              // Hard enforce desktop if LinkedIn still pushed to mobile
              const afterNavUrl = page.url();
              if (afterNavUrl.includes('/m/')) {
                const forceDesktop = afterNavUrl
                  .replace('/m/', '/')
                  .replace('/flagship-web/search/', '/search/');
                console.log(`[Scrape] Forcing desktop after nav: ${forceDesktop}`);
                await page.goto(forceDesktop, { waitUntil: 'domcontentloaded', timeout: 60000 });
              }
            } catch (e) {
              console.log(`[Scrape] Initial navigation timeout, but continuing:`, e);
            }
            
            // Wait a bit for basic content
            await new Promise(resolve => setTimeout(resolve, 3000));
            
            // Get current cookies and save them if session is working
            try {
              const cookies = await page.cookies();
              console.log(`[Scrape] Current cookies count: ${cookies.length}`);
              
              // If we have fresh cookies, update the session in database
              if (cookies.length > 20) {
                console.log(`[Scrape] Found fresh cookies, saving to database...`);
                // Note: You could implement cookie refresh here
              }
            } catch (e) {
              console.log(`[Scrape] Could not save fresh cookies:`, e);
            }

            // Check for LinkedIn login requirement - FAIL IMMEDIATELY if on login page
            const currentUrlCheck = await page.url();
            console.log(`[Scrape] Initial URL check: ${currentUrlCheck}`);
            
            if (currentUrlCheck.includes('/login') || currentUrlCheck.includes('/uas/login')) {
              console.log(`[Scrape] ==========================================`);
              console.log(`[Scrape] SESSION EXPIRED - Cookies Invalid`);
              console.log(`[Scrape] ==========================================`);
              console.log(`[Scrape] Your LinkedIn session has expired.`);
              console.log(`[Scrape] Please capture a fresh session using the browser extension.`);
              console.log(`[Scrape] Instructions:`);
              console.log(`[Scrape] 1. Install the extension (see COMPLETE_SETUP.md)`);
              console.log(`[Scrape] 2. Log into LinkedIn in your browser`);
              console.log(`[Scrape] 3. Click extension icon -> "Capture Session"`);
              console.log(`[Scrape] 4. Try scraping again`);
              console.log(`[Scrape] ==========================================`);
              
              throw new Error('LinkedIn session expired. Please use the browser extension to capture a fresh session. See COMPLETE_SETUP.md for instructions.');
            }
            
            // Advanced LinkedIn-specific result detection and bypass
            console.log(`[Scrape] Implementing advanced LinkedIn result detection...`);
            
            // Check for LinkedIn's specific blocking patterns
            let linkedinBlockingCheck: any;
            try {
              linkedinBlockingCheck = await page.evaluate(() => {
                // Check for common LinkedIn blocking indicators
                const bodyText = document.body.textContent || '';
                const hasBlockingIndicators = 
                  bodyText.includes('unusual traffic') ||
                  bodyText.includes('automated requests') ||
                  bodyText.includes('verify you are human') ||
                  bodyText.includes('security check') ||
                  bodyText.includes('captcha') ||
                  bodyText.includes('blocked') ||
                  bodyText.includes('restricted');
                
                // Check for empty results with loading indicators
                const hasLoadingElements = document.querySelectorAll('[role="progressbar"], .loading-spinner, .shimmer-card').length > 0;
                const hasEmptyResults = document.querySelectorAll('.search-no-results, .empty-state, .no-results').length > 0;
                
                // Check for LinkedIn's specific error patterns
                const hasLinkedInErrors = document.querySelectorAll('.error, .alert-error, .feed-shared-error').length > 0;
                
                // Check if we're getting a minimal page (blocking indicator)
                const hasMinimalContent = bodyText.length < 1000 && hasLoadingElements;
                
                return {
                  hasBlockingIndicators,
                  hasLoadingElements,
                  hasEmptyResults,
                  hasLinkedInErrors,
                  hasMinimalContent,
                  bodyLength: bodyText.length,
                  url: window.location.href
                };
              });
              
              console.log(`[Scrape] LinkedIn blocking check:`, linkedinBlockingCheck);
            } catch (e) {
              console.log(`[Scrape] Error checking blocking patterns (navigation occurred):`, e);
              linkedinBlockingCheck = { hasBlockingIndicators: false, hasMinimalContent: false };
            }
            
            if (linkedinBlockingCheck && (linkedinBlockingCheck.hasBlockingIndicators || linkedinBlockingCheck.hasMinimalContent)) {
              console.log(`[Scrape] LinkedIn blocking detected, attempting bypass...`);
              
              // Try to bypass by refreshing and waiting longer
              await page.reload({ waitUntil: 'networkidle2', timeout: 60000 });
              await new Promise(resolve => setTimeout(resolve, 10000 + Math.random() * 10000));
              
              // Try different approach - go to LinkedIn homepage first
              await page.goto('https://www.linkedin.com/', { waitUntil: 'networkidle2', timeout: 30000 });
              await new Promise(resolve => setTimeout(resolve, 5000 + Math.random() * 5000));
              
              // Try to access search through navigation
              await page.goto('https://www.linkedin.com/search/', { waitUntil: 'networkidle2', timeout: 30000 });
              await new Promise(resolve => setTimeout(resolve, 3000 + Math.random() * 3000));
              
              // Now try the specific search
              await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });
              await new Promise(resolve => setTimeout(resolve, 8000 + Math.random() * 5000));
            }

            // Enhanced human-like behavior simulation with sophisticated patterns
            console.log(`[Scrape] Simulating advanced human behavior...`);
            
            // Sophisticated mouse movement patterns
            const mousePatterns = [
              // Pattern 1: Reading behavior - slow, deliberate movements
              async () => {
                await page.mouse.move(200, 150);
                await new Promise(resolve => setTimeout(resolve, 800 + Math.random() * 1200));
                await page.mouse.move(400, 200);
                await new Promise(resolve => setTimeout(resolve, 600 + Math.random() * 800));
                await page.mouse.move(600, 180);
                await new Promise(resolve => setTimeout(resolve, 1000 + Math.random() * 1500));
              },
              // Pattern 2: Scanning behavior - quick movements across page
              async () => {
                await page.mouse.move(100, 100);
                await new Promise(resolve => setTimeout(resolve, 200 + Math.random() * 300));
                await page.mouse.move(800, 100);
                await new Promise(resolve => setTimeout(resolve, 300 + Math.random() * 400));
                await page.mouse.move(400, 300);
                await new Promise(resolve => setTimeout(resolve, 400 + Math.random() * 500));
              },
              // Pattern 3: Focused behavior - small movements around content
              async () => {
                await page.mouse.move(300, 250);
                await new Promise(resolve => setTimeout(resolve, 500 + Math.random() * 700));
                await page.mouse.move(320, 270);
                await new Promise(resolve => setTimeout(resolve, 300 + Math.random() * 500));
                await page.mouse.move(350, 260);
                await new Promise(resolve => setTimeout(resolve, 400 + Math.random() * 600));
              }
            ];
            
            // Execute random mouse pattern
            const selectedPattern = mousePatterns[Math.floor(Math.random() * mousePatterns.length)];
            await selectedPattern();
            
            // Enhanced scrolling with realistic human patterns
            console.log(`[Scrape] Performing sophisticated scrolling patterns...`);
            
            const scrollPatterns = [
              // Pattern 1: Slow reader - small increments with pauses
              async () => {
                for (let i = 0; i < 20; i++) {
                  const scrollAmount = 150 + Math.random() * 200;
                  await page.evaluate((amount) => window.scrollBy(0, amount), scrollAmount);
                  await new Promise(resolve => setTimeout(resolve, 1200 + Math.random() * 2000));
                  
                  // Occasionally scroll back slightly (human behavior)
                  if (Math.random() < 0.2) {
                    await page.evaluate(() => window.scrollBy(0, -50));
                    await new Promise(resolve => setTimeout(resolve, 500 + Math.random() * 800));
                  }
                }
              },
              // Pattern 2: Quick scanner - larger increments with shorter pauses
              async () => {
                for (let i = 0; i < 12; i++) {
                  const scrollAmount = 300 + Math.random() * 400;
                  await page.evaluate((amount) => window.scrollBy(0, amount), scrollAmount);
                  await new Promise(resolve => setTimeout(resolve, 600 + Math.random() * 1000));
                }
              },
              // Pattern 2: Focused reader - medium increments with reading pauses
              async () => {
                for (let i = 0; i < 15; i++) {
                  const scrollAmount = 200 + Math.random() * 300;
                  await page.evaluate((amount) => window.scrollBy(0, amount), scrollAmount);
                  
                  // Longer pause every few scrolls (reading behavior)
                  const pauseTime = i % 3 === 0 ? 2000 + Math.random() * 3000 : 800 + Math.random() * 1200;
                  await new Promise(resolve => setTimeout(resolve, pauseTime));
                }
              }
            ];
            
            // Execute random scroll pattern
            const selectedScrollPattern = scrollPatterns[Math.floor(Math.random() * scrollPatterns.length)];
            await selectedScrollPattern();
            
            // Add realistic page interaction patterns
            console.log(`[Scrape] Adding realistic page interactions...`);
            
            // Simulate occasional clicks (but not on actual elements)
            if (Math.random() < 0.3) {
              await page.mouse.click(400 + Math.random() * 200, 200 + Math.random() * 200);
              await new Promise(resolve => setTimeout(resolve, 500 + Math.random() * 1000));
            }
            
            // Simulate keyboard activity (typing in search or other fields)
            if (Math.random() < 0.2) {
              await page.keyboard.type(' ', { delay: 100 + Math.random() * 200 });
              await new Promise(resolve => setTimeout(resolve, 300 + Math.random() * 500));
              await page.keyboard.press('Backspace');
              await new Promise(resolve => setTimeout(resolve, 200 + Math.random() * 400));
            }
    
    // Advanced modal dismissal with PhantomBuster-style techniques
    console.log(`[Scrape] Dismissing modals and overlays...`);
    
    try {
      // Multiple attempts with different strategies
      for (let attempt = 1; attempt <= 3; attempt++) {
        console.log(`[Scrape] Modal dismissal attempt ${attempt}`);
        
        // Strategy 1: Look for common close buttons
        const closeSelectors = [
          '[aria-label="Dismiss"]',
          '.msg-overlay-bubble-header__controls button',
          'button[aria-label*="close"]',
          '.artdeco-modal__dismiss',
          '.modal-dismiss',
          '.close-button',
          '[data-test-modal-close-btn]',
          '.feed-shared-update-v2__dismiss',
          '.feed-shared-control-menu__item--dismiss'
        ];
        
        for (const selector of closeSelectors) {
          const buttons = await page.$$(selector);
          for (const btn of buttons) {
            try {
              const isVisible = await page.evaluate((el: any) => {
                const rect = el.getBoundingClientRect();
                const style = window.getComputedStyle(el);
                return rect.width > 0 && rect.height > 0 && 
                       style.display !== 'none' && 
                       style.visibility !== 'hidden' &&
                       style.opacity !== '0';
              }, btn);

              if (isVisible) {
                console.log(`[Scrape] Clicking visible close button: ${selector}`);
                await btn.click();
                await new Promise(resolve => setTimeout(resolve, 1000 + Math.random() * 500));
                break;
              }
            } catch (e) {
              // Ignore errors
            }
          }
        }

        // Strategy 2: Press Escape multiple times
        await page.keyboard.press('Escape');
        await new Promise(resolve => setTimeout(resolve, 300));
        await page.keyboard.press('Escape');
        await new Promise(resolve => setTimeout(resolve, 300));

        // Strategy 3: Click outside modal areas
        await page.mouse.click(50, 50);
        await new Promise(resolve => setTimeout(resolve, 300));
        await page.mouse.click(1000, 100);
        await new Promise(resolve => setTimeout(resolve, 300));

        // Strategy 4: Check if modals are still present
        const modalCount = await page.evaluate(() => {
          const modals = document.querySelectorAll('.artdeco-modal, .modal, .overlay, .popup');
          return modals.length;
        });
        
        if (modalCount === 0) {
          console.log(`[Scrape] All modals dismissed successfully`);
          break;
        }
        
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    } catch (e) {
      console.log(`[Scrape] Error dismissing modals:`, e);
    }
    
    // Check if there's an overlay or if we need to click something to proceed
    const overlayCheck = await page.evaluate(() => {
      const modals = document.querySelectorAll('[role="dialog"], .artdeco-modal, .msg-overlay-bubble-header');
      const alerts = document.querySelectorAll('.alert-banner, .payment-failure-global-alert');
      return {
        modalCount: modals.length,
        alertCount: alerts.length,
        visibleModals: Array.from(modals).filter(m => {
          const style = window.getComputedStyle(m);
          return style.display !== 'none' && style.visibility !== 'hidden';
        }).length
      };
    });
    console.log(`[Scrape] Overlay check:`, overlayCheck);
    
    // Check if we're logged in and what's on the page
    const pageInfo = await page.evaluate(() => {
      const nav = document.querySelector('nav[role="navigation"]');
      const loginForm = document.querySelector('form[action*="login"]');
      const searchResults = document.querySelector('.search-results__list');
      const noResults = document.querySelector('.search-no-results');
      const pageTitle = document.title;
      
      return {
        hasNav: !!nav,
        hasLoginForm: !!loginForm,
        hasSearchResults: !!searchResults,
        hasNoResults: !!noResults,
        title: pageTitle,
        url: window.location.href
      };
    }).catch(() => ({ error: 'Failed to evaluate page' })) as any;
    
    console.log(`[Scrape] Page info:`, JSON.stringify(pageInfo, null, 2));
    
    // If not logged in, try to debug why
    if ('error' in pageInfo) {
      console.log(`[Scrape] Error getting page info: ${pageInfo.error}`);
    } else if (!pageInfo.hasNav) {
      console.log(`[Scrape] WARNING: Not logged in. Current URL: ${pageInfo.url}`);
      
      // Check if we're being redirected to login
      if (pageInfo.url.includes('login') || pageInfo.hasLoginForm) {
        throw new Error('LinkedIn session expired or invalid. Please use the browser extension to capture a fresh session. See COMPLETE_SETUP.md for instructions.');
      }
    }
    
    // PhantomBuster-style result detection with multiple strategies
    console.log(`[Scrape] Detecting search results with advanced techniques...`);
    
    // Strategy 1: Wait for page to stabilize
    const stabilizationTime = 5000;
    console.log(`[Scrape] Waiting ${stabilizationTime}ms for page to stabilize...`);
    await new Promise(resolve => setTimeout(resolve, stabilizationTime));
    
    // Wait for BigPipe content to render - LinkedIn loads in chunks
    console.log(`[Scrape] Waiting for BigPipe content to render...`);
    let contentRendered = false;
    let attempts = 0;
    const maxAttempts = 60; // 30 seconds total (500ms * 60)
    
    while (!contentRendered && attempts < maxAttempts) {
      try {
        const checkResult = await page.evaluate(() => {
          // Check for actual content, not just loading indicators
          const main = document.querySelector('main');
          const hasResults = !!document.querySelector('[class*="result"]');
          const hasListItems = document.querySelectorAll('li').length > 20;
          const visibleText = document.body.innerText.length > 1000;
          
          // Check specifically for LinkedIn search results
          const searchResultsList = document.querySelector('.search-results__list, .search-results__list-container, .reusable-search__result-container');
          const hasCompanyCards = document.querySelectorAll('[data-entity-urn*="company"]').length > 0;
          
          return {
            hasMain: !!main,
            hasResults,
            hasListItems,
            hasVisibleText: visibleText,
            hasSearchList: !!searchResultsList,
            hasCompanyCards,
            textLength: document.body.innerText.length,
            lisCount: document.querySelectorAll('li').length
          };
        });
        
        console.log(`[Scrape] Content check (attempt ${attempts + 1}/${maxAttempts}):`, checkResult);
        
        // Consider content rendered if we have substantial text and list items or company cards
        if ((checkResult.hasMain && checkResult.hasVisibleText) || 
            checkResult.hasCompanyCards || 
            checkResult.lisCount > 30) {
          contentRendered = true;
          console.log(`[Scrape] Content rendered successfully after ${(attempts + 1) * 500}ms`);
          break;
        } else {
          await new Promise(resolve => setTimeout(resolve, 500));
          attempts++;
        }
      } catch (e) {
        console.log(`[Scrape] Error checking content:`, e);
        await new Promise(resolve => setTimeout(resolve, 500));
        attempts++;
      }
    }
    
    if (!contentRendered) {
      console.log(`[Scrape] Warning: Content rendering timeout reached, continuing anyway...`);
    }
    
    // Strategy 2: Check for various result container patterns
    const resultSelectors = [
      'ul.search-results__list > li',
      'li.reusable-search__result-container',
      '.search-result__wrapper',
      '.reusable-search-simple-insight',
      '.entity-result',
      '.search-result',
      '.search-results__list li',
      '.reusable-search__result-container',
      '.search-results-container li',
      '.search-results li',
      '[data-test-id="search-result"]',
      '.search-results__list-item'
    ];
    
    let companyElements: any[] = [];
    let foundResults = false;
    
    // Try each selector
    for (const selector of resultSelectors) {
      try {
        companyElements = await page.$$(selector);
        if (companyElements.length > 0) {
          console.log(`[Scrape] Found ${companyElements.length} results with selector: ${selector}`);
          foundResults = true;
          break;
        }
      } catch (e) {
        // Continue to next selector
      }
    }
    
    // Strategy 3: If no results found, try advanced scrolling and waiting
    if (!foundResults) {
      console.log(`[Scrape] No results found with standard selectors, trying advanced techniques...`);
      
      // Wait for content to actually render - LinkedIn uses BigPipe and lazy loading
      console.log(`[Scrape] Waiting for content to render...`);
      
      // Wait for actual content to appear, not just loading indicators to disappear
      let contentRendered = false;
      let attempts = 0;
      const maxAttempts = 40; // 20 seconds total (500ms * 40)
      
      while (!contentRendered && attempts < maxAttempts) {
        try {
          const hasContent = await page.evaluate(() => {
            // Check for various content indicators
            const hasMain = !!document.querySelector('main');
            const hasResults = !!document.querySelector('[class*="result"]');
            const hasListItems = document.querySelectorAll('li').length > 20; // LinkedIn typically has nav items
            const hasVisibleText = document.body.innerText.length > 1000;
            
            return { hasMain, hasResults, hasListItems, hasVisibleText };
          });
          
          console.log(`[Scrape] Content check (attempt ${attempts + 1}/${maxAttempts}):`, hasContent);
          
          if (hasContent.hasMain || hasContent.hasResults || (hasContent.hasListItems && hasContent.hasVisibleText)) {
            contentRendered = true;
            console.log(`[Scrape] Content rendered successfully after ${attempts * 500}ms`);
          } else {
            await new Promise(resolve => setTimeout(resolve, 500));
            attempts++;
          }
        } catch (e) {
          console.log(`[Scrape] Error checking content:`, e);
          await new Promise(resolve => setTimeout(resolve, 500));
          attempts++;
        }
      }
      
      if (!contentRendered) {
        console.log(`[Scrape] Warning: Content rendering timeout reached, but continuing anyway...`);
      }
      
      // Check if we're on the right page
      const currentUrl = await page.url();
      console.log(`[Scrape] Current URL after navigation: ${currentUrl}`);
      
      // Debug: Check what's actually on the page
      const pageDebug = await page.evaluate(() => {
        return {
          title: document.title,
          url: window.location.href,
          hasMain: !!document.querySelector('main'),
          hasResultsList: !!document.querySelector('[class*="results"]'),
          allClasses: Array.from(document.body.classList),
          visibleText: document.body.innerText.substring(0, 500)
        };
      }).catch((e) => ({ error: e.message }));
      console.log(`[Scrape] Page debug info:`, pageDebug);
      
      // Try scrolling with different patterns
      for (let scrollAttempt = 1; scrollAttempt <= 5; scrollAttempt++) {
        console.log(`[Scrape] Advanced scroll attempt ${scrollAttempt}`);
        
        // Different scroll patterns
        if (scrollAttempt === 1) {
          // Slow scroll down
          for (let i = 0; i < 10; i++) {
            await page.evaluate(() => window.scrollBy(0, 200));
            await new Promise(resolve => setTimeout(resolve, 200));
          }
        } else if (scrollAttempt === 2) {
          // Fast scroll to bottom
          await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        } else if (scrollAttempt === 3) {
          // Scroll to middle, then bottom
          await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight / 2));
          await new Promise(resolve => setTimeout(resolve, 1000));
          await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        } else if (scrollAttempt === 4) {
          // Scroll up and down (human behavior)
          await page.evaluate(() => window.scrollTo(0, 0));
          await new Promise(resolve => setTimeout(resolve, 1000));
          await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        } else {
          // Random scroll pattern
          await page.evaluate(() => {
            const scrollHeight = document.body.scrollHeight;
            const randomPosition = Math.random() * scrollHeight;
            window.scrollTo(0, randomPosition);
          });
        }
        
        await new Promise(resolve => setTimeout(resolve, 3000));
        
        // Try all selectors again
        for (const selector of resultSelectors) {
          try {
            companyElements = await page.$$(selector);
            if (companyElements.length > 0) {
              console.log(`[Scrape] Found ${companyElements.length} results after scroll attempt ${scrollAttempt} with selector: ${selector}`);
              foundResults = true;
              break;
            }
          } catch (e) {
            // Continue
          }
        }
        
        if (foundResults) break;
      }
    }
    
    // BigPipe JSON fallback if still nothing (mobile view often hides DOM) - moved after results initialization
    
    // Strategy 4: Check for "no results" or "loading" states
    if (!foundResults) {
      console.log(`[Scrape] Checking for no results or loading states...`);
      
      const pageState = await page.evaluate(() => {
        const noResults = document.querySelector('.search-no-results, .no-results, .empty-state');
        const loading = document.querySelector('.loading, .spinner, .skeleton');
        const error = document.querySelector('.error, .alert-error');
        const resultsCount = document.querySelector('.search-results__total, .results-count');
        
        return {
          hasNoResults: !!noResults,
          isLoading: !!loading,
          hasError: !!error,
          resultsCount: resultsCount ? resultsCount.textContent : null,
          bodyText: document.body.textContent.substring(0, 500)
        };
      });
      
      console.log(`[Scrape] Page state:`, pageState);
      
      if (pageState.hasNoResults) {
        console.log(`[Scrape] No results found on page`);
      } else if (pageState.isLoading) {
        console.log(`[Scrape] Page still loading, waiting longer...`);
        await new Promise(resolve => setTimeout(resolve, 10000));
        
        // Try one more time
        for (const selector of resultSelectors) {
          try {
            companyElements = await page.$$(selector);
            if (companyElements.length > 0) {
              console.log(`[Scrape] Found ${companyElements.length} results after extended wait with selector: ${selector}`);
              foundResults = true;
              break;
            }
          } catch (e) {
            // Continue
          }
        }
      }
    }
    
    // Take a screenshot for debugging
    try {
      const screenshot = await page.screenshot({ fullPage: false });
      console.log(`[Scrape] Screenshot taken (size: ${screenshot.length} bytes)`);
    } catch (e) {
      console.log(`[Scrape] Screenshot failed:`, e);
    }

    const results: any[] = [];

    // Try BigPipe JSON extraction IMMEDIATELY if no DOM results (mobile pages have JSON but no rendered DOM)
    // This is critical for PhantomBuster-like behavior - extract data directly from JSON payloads
    // Run this check early, right after initial DOM attempts fail
    if (!foundResults) {
      console.log(`[Scrape] Attempting BigPipe JSON extraction from page source...`);
      
      // First try: Extract from captured API responses (if any)
      if (apiResponses.length > 0) {
        console.log(`[Scrape] Processing ${apiResponses.length} captured API responses...`);
        for (const apiResponse of apiResponses) {
          try {
            const parsed = JSON.parse(apiResponse);
            // Use same extraction logic (will be defined below)
            // This will be handled in the page.evaluate below
          } catch (e) {
            // Not valid JSON or already processed
          }
        }
      }
      
      try {
        // Also pass API responses to page context for extraction
        const bigPipeResults = await page.evaluate((apiResps: string[]) => {
          const results: { title: string; url: string }[] = [];
          
          const pushResult = (title?: string, url?: string, type?: string) => {
            if (!title || !url) return;
            try {
              const absUrl = url.startsWith('http') ? url : `https://www.linkedin.com${url}`;
              // Accept both company and people URLs
              const isCompany = absUrl.includes('/company/') || absUrl.includes('entityUrn=') || absUrl.includes('company');
              const isPeople = absUrl.includes('/in/') || absUrl.includes('profile') || absUrl.includes('people');
              
              if (isCompany || isPeople || !type) {
                results.push({ title: title.trim(), url: absUrl });
              }
            } catch {}
          };
          
          const tryParseJSON = (text: string) => { 
            try { 
              return JSON.parse(text); 
            } catch { 
              return null; 
            } 
          };
          
          // Improved recursive object scanner for nested JSON structures
          const scanObject = (obj: any, depth = 0): void => {
            if (depth > 10 || !obj || typeof obj !== 'object') return;
            
            // Check for elements array (LinkedIn's main result container)
            if (obj.elements && Array.isArray(obj.elements)) {
              for (const el of obj.elements) {
                if (!el || typeof el !== 'object') continue;
                
                // Try multiple title extraction paths
                const title = (el?.title?.text) || (el?.title) || (el?.headline) || (el?.name) || 
                             (el?.displayName) || (el?.companyName) || (el?.trackingUrn?.replace(/urn:li:[^:]+:/, ''));
                
                // Try multiple URL extraction paths
                const nav = el?.navigationUrl || el?.navigationUrlV2 || el?.navigationContext?.url || 
                           el?.url || el?.entityResult?.navigationUrl || el?.miniProfile?.picture?.actionTarget;
                
                if (nav && typeof nav === 'string') pushResult(title, nav);
                
                // Check for nested company objects
                const mini = el?.entityMiniCompany || el?.miniCompany || el?.company || el?.companyResult || 
                           el?.entityResult?.entityResult || el?.entity;
                if (mini) {
                  const name = mini?.name || mini?.localizedName || mini?.displayName;
                  const compUrl = mini?.url || mini?.navigationUrl || mini?.actionTarget;
                  if (name && compUrl) pushResult(name, compUrl);
                }
                
                // Check entityUrn for company/people references
                const urn = el?.entityUrn || el?.trackingUrn || '';
                if (typeof urn === 'string') {
                  const urnParts = urn.split(':');
                  if (urnParts.length >= 4) {
                    if (urn.includes('company')) {
                      const companyName = el?.title || el?.name || urnParts[urnParts.length - 1];
                      pushResult(companyName, `https://www.linkedin.com/company/${urnParts[urnParts.length - 1]}/`);
                    } else if (urn.includes('profile') || urn.includes('member')) {
                      const personName = el?.title || el?.name || el?.headline || urnParts[urnParts.length - 1];
                      pushResult(personName, `https://www.linkedin.com/in/${urnParts[urnParts.length - 1]}/`);
                    }
                  }
                }
              }
            }
            
            // Recursively scan all object properties
            for (const k of Object.keys(obj)) {
              const v = (obj as any)[k];
              if (v && typeof v === 'object') scanObject(v, depth + 1);
              if (Array.isArray(v)) {
                for (const item of v) {
                  if (item && typeof item === 'object') scanObject(item, depth + 1);
                }
              }
            }
          };
          
          // Process API responses first (most reliable source) - BEFORE scanning DOM
          if (apiResps && apiResps.length > 0) {
            console.log(`[Scrape] Processing ${apiResps.length} API responses in page context`);
            for (const apiResp of apiResps) {
              try {
                const parsed = JSON.parse(apiResp);
                scanObject(parsed); // Scan immediately
              } catch (e) {
                // Not valid JSON or already processed
              }
            }
          }
          
          // Collect all potential JSON sources
          const candidates: string[] = [];
          
          // 0. Add API responses to candidates (most reliable)
          if (apiResps && apiResps.length > 0) {
            candidates.push(...apiResps);
          }
          
          // 1. All script tags (LinkedIn embeds JSON in scripts)
          const scriptNodes = Array.from(document.querySelectorAll('script'));
          for (const script of scriptNodes) {
            const text = script.textContent || script.innerHTML || '';
            if (text && (text.includes('"elements":') || text.includes('collectionResponse') || 
                         text.includes('entityUrn') || text.includes('entityResult'))) {
              candidates.push(text);
            }
          }
          
          // 2. Full page HTML source (JSON might be embedded in HTML comments or data attributes)
          const htmlSource = document.documentElement.outerHTML;
          if (htmlSource.includes('"elements":') || htmlSource.includes('collectionResponse')) {
            candidates.push(htmlSource);
          }
          
          // 3. Body text content (JSON might appear in text nodes)
          const bodyText = document.body?.textContent || document.body?.innerHTML || '';
          if (bodyText.includes('"elements":') || bodyText.includes('collectionResponse')) {
            candidates.push(bodyText);
          }
          
          // 4. Try to extract JSON from embedded data
          const dataScripts = Array.from(document.querySelectorAll('script[type="application/json"]'));
          for (const ds of dataScripts) {
            const text = ds.textContent || '';
            if (text) candidates.push(text);
          }
          
          // 5. Check for JSON in ALL script tags (not just those with specific markers)
          // LinkedIn sometimes embeds JSON in any script tag
          const allScripts = Array.from(document.querySelectorAll('script'));
          for (const script of allScripts) {
            const text = script.textContent || script.innerHTML || '';
            // Look for JSON-like structures (even partial)
            if (text.length > 100 && (text.includes('{"') || text.includes('"elements"') || 
                text.includes('collectionResponse') || text.includes('entityUrn'))) {
              candidates.push(text);
            }
          }
          
          console.log(`[Scrape] Found ${candidates.length} candidate JSON sources`);
          
          // Try to parse each candidate
          for (const cand of candidates) {
            if (!cand || cand.length < 50) continue;
            
            // Try direct parsing
            const direct = tryParseJSON(cand);
            if (direct) {
              scanObject(direct);
              continue;
            }
            
            // Try extracting JSON objects from text using better regex
            // Look for complete JSON objects, not just any braces
            const jsonMatches = cand.match(/\{"data":\s*\{[^}]*"elements":\s*\[[^\]]*\][^}]*\}[^}]*\}/g) ||
                               cand.match(/\{[^{]*"elements":\s*\[[^\]]*\][^}]*\}/g) ||
                               cand.match(/\{"entityUrn"[^}]*"elements"[^}]*\}/g);
            
            if (jsonMatches) {
              for (const match of jsonMatches) {
                const parsed = tryParseJSON(match);
                if (parsed) scanObject(parsed);
              }
            }
            
            // Also try to find and extract collectionResponse objects
            const collectionMatches = cand.match(/collectionResponse[^{]*\{[^}]*"elements"[^}]*\[[^\]]*\][^}]*\}/g);
            if (collectionMatches) {
              for (const match of collectionMatches) {
                const cleanMatch = match.replace(/^[^{]*/, '').replace(/[^}]*$/, '');
                const parsed = tryParseJSON(cleanMatch);
                if (parsed) scanObject(parsed);
              }
            }
          }
          
          // Deduplicate results
          const seen = new Set<string>();
          const uniq: { title: string; url: string }[] = [];
          for (const r of results) { 
            if (r.url && !seen.has(r.url)) { 
              seen.add(r.url); 
              uniq.push(r); 
            } 
          }
          
          console.log(`[Scrape] Extracted ${uniq.length} unique results from JSON`);
          return uniq.slice(0, 50); // Increased limit for better extraction
        }, apiResponses);
        
        if (bigPipeResults && bigPipeResults.length > 0) {
          console.log(`[Scrape] ✅ Extracted ${bigPipeResults.length} results from BigPipe JSON`);
          for (const r of bigPipeResults) {
            if (r.title && r.url) {
              results.push({ title: r.title, url: r.url, root });
            }
          }
          foundResults = true;
          companyElements = []; // Clear empty DOM elements
        } else {
          console.log(`[Scrape] BigPipe JSON extraction found 0 results`);
        }
      } catch (e) {
        console.log(`[Scrape] BigPipe parsing error:`, e);
      }
    }

    if (root === 'companies') {
      // Try to get items from the actual list
      let companyElements: any[] = await page.$$('ul.search-results__list > li');
      console.log(`[Scrape] Tried ul.search-results__list > li: ${companyElements.length}`);
      
      if (companyElements.length === 0) {
        companyElements = await page.$$('li.reusable-search__result-container') as any;
        console.log(`[Scrape] Tried li.reusable-search__result-container: ${companyElements.length}`);
      }
      if (companyElements.length === 0) {
        companyElements = await page.$$('.search-result__wrapper') as any;
        console.log(`[Scrape] Tried .search-result__wrapper: ${companyElements.length}`);
      }
      if (companyElements.length === 0) {
        companyElements = await page.$$('.reusable-search-simple-insight') as any;
        console.log(`[Scrape] Tried .reusable-search-simple-insight: ${companyElements.length}`);
      }
      if (companyElements.length === 0) {
        companyElements = await page.$$('.entity-result') as any;
        console.log(`[Scrape] Tried .entity-result: ${companyElements.length}`);
      }
      if (companyElements.length === 0) {
        companyElements = await page.$$('.search-result') as any;
        console.log(`[Scrape] Tried .search-result: ${companyElements.length}`);
      }
      
      console.log(`[Scrape] Found ${companyElements.length} company results`);
      
      // Debug: Check what elements are actually on the page
      if (companyElements.length === 0) {
        const pageContent = await page.evaluate(() => {
          const allLinks = Array.from(document.querySelectorAll('a')).map(a => ({
            text: a.textContent?.trim().substring(0, 50),
            href: a.href
          })).slice(0, 10);
          
          // Look for any search-related elements
          const searchElements = Array.from(document.querySelectorAll('[class*="search"], [class*="result"]')).slice(0, 5).map(el => ({
            tag: el.tagName,
            class: el.className,
            text: el.textContent?.trim().substring(0, 100)
          }));
          
          // Check body content
          const bodyClasses = document.body?.className || '';
          const hasSearchInBody = bodyClasses.includes('search');
          
          // Look for main content area
          const mainContent = document.querySelector('main, .core-rail, .application-outlet, [role="main"]');
          const mainContentClass = mainContent?.className || '';
          const mainContentText = mainContent?.textContent?.trim().substring(0, 200) || '';
          
          // Look for specific LinkedIn result containers
          const resultsContainers = Array.from(document.querySelectorAll('.search-results-container, .search-results, ul.search-results__list'));
          const listItems = Array.from(document.querySelectorAll('li.reusable-search__result-container, li.search-result'));
          
          // Check what's inside the results container
          let containerContent = '';
          if (resultsContainers.length > 0) {
            containerContent = resultsContainers[0].textContent?.trim().substring(0, 500) || '';
          }
          
          // Check for any hidden elements or loading states
          const loadingElements = Array.from(document.querySelectorAll('[class*="loading"], [class*="spinner"], [class*="skeleton"]'));
          const hiddenElements = Array.from(document.querySelectorAll('[style*="display: none"], [style*="visibility: hidden"]'));
          
          return { 
            links: allLinks,
            searchElements: searchElements,
            bodyClass: bodyClasses,
            hasSearchInBody: hasSearchInBody,
            mainContentClass: mainContentClass,
            mainContentPreview: mainContentText,
            resultsContainersCount: resultsContainers.length,
            listItemsCount: listItems.length,
            containerContent: containerContent,
            loadingElementsCount: loadingElements.length,
            hiddenElementsCount: hiddenElements.length,
            url: window.location.href
          };
        });
        console.log(`[Scrape] Debug - Page content:`, JSON.stringify(pageContent, null, 2));
      
        // If we have results count but no items, try waiting longer
        if (pageContent.containerContent && pageContent.containerContent.includes('results') && companyElements.length === 0) {
          console.log(`[Scrape] Results count found but no items. LinkedIn may be blocking automation.`);
          
          // Check if LinkedIn is showing a paywall or restriction
          const hasPaywall = await page.evaluate(() => {
            const paywallText = document.body.textContent || '';
            return paywallText.includes('Premium') || paywallText.includes('Upgrade');
          });
          
          if (hasPaywall) {
            console.log(`[Scrape] LinkedIn paywall detected`);
          }
          
          // Try to get the actual HTML to see what's being rendered
          const mainContentHTML = await page.evaluate(() => {
            const main = document.querySelector('main');
            return main ? main.innerHTML.substring(0, 2000) : '';
          });
          console.log(`[Scrape] Main content HTML preview:`, mainContentHTML.substring(0, 500));
          
        // Final check - throw more specific error
        if (companyElements.length === 0) {
          throw new Error('LinkedIn anti-automation detected. The PhantomBuster-style approach needs further refinement. This is a known limitation with LinkedIn\'s sophisticated bot detection. Consider using the Chrome extension as an alternative method.');
        }
        }
      }
      
      for (let i = 0; i < Math.min(companyElements.length, 10); i++) {
        const element = companyElements[i];
        try {
          // Try multiple selectors for company data
          const title = await page.evaluate((el: any) => {
            const titleEl = el.querySelector('.search-result__result-link, .entity-result__title-text a, a[data-control-name="search_srp_result"]');
            return titleEl?.textContent?.trim() || '';
          }, element).catch(() => '');
          
          const link = await page.evaluate((el: any) => {
            const linkEl = el.querySelector('.search-result__result-link, .entity-result__title-text a, a[data-control-name="search_srp_result"]');
            return linkEl?.href || '';
          }, element).catch(() => '');
          
          const subtitle = await page.evaluate((el: any) => {
            const subEl = el.querySelector('.subline-level-1, .entity-result__primary-subtitle');
            return subEl?.textContent?.trim() || '';
          }, element).catch(() => '');
          
          const description = await page.evaluate((el: any) => {
            const descEl = el.querySelector('.search-result__snippets, .entity-result__summary');
            return descEl?.textContent?.trim() || '';
          }, element).catch(() => '');
          
          const image = await page.evaluate((el: any) => {
            const imgEl = el.querySelector('.search-result__image img, .entity-result__image img');
            return imgEl?.src || '';
          }, element).catch(() => '');
          
          if (title) {
            results.push({
              id: `company-${i}`,
              title: title || 'Unknown Company',
              subtitle: subtitle || '',
              description: description || '',
              url: link || '',
              location: '',
              image: image || ''
            });
          }
        } catch (e) {
          console.error(`Error extracting company ${i}:`, e);
        }
      }
    }
    
    if (root === 'people') {
      // Extract people results
      const peopleElements = await page.$$('.search-result__wrapper');
      console.log(`[Scrape] Found ${peopleElements.length} people results`);
      
      for (let i = 0; i < Math.min(peopleElements.length, 10); i++) {
        const element = peopleElements[i];
        try {
          const title = await page.evaluate((el: any) => {
            const titleEl = el.querySelector('.search-result__result-link');
            return titleEl?.textContent?.trim() || '';
          }, element).catch(() => '');
          
          const link = await page.evaluate((el: any) => {
            const linkEl = el.querySelector('.search-result__result-link');
            return linkEl?.href || '';
          }, element).catch(() => '');
          
          const subtitle = await page.evaluate((el: any) => {
            const subEl = el.querySelector('.subline-level-1');
            return subEl?.textContent?.trim() || '';
          }, element).catch(() => '');
          
          const description = await page.evaluate((el: any) => {
            const descEl = el.querySelector('.search-result__snippets');
            return descEl?.textContent?.trim() || '';
          }, element).catch(() => '');
          
          const image = await page.evaluate((el: any) => {
            const imgEl = el.querySelector('.search-result__image img');
            return imgEl?.src || '';
          }, element).catch(() => '');
          
          results.push({
            id: `person-${i}`,
            title: title || 'Unknown Person',
            subtitle: subtitle || '',
            description: description || '',
            url: link || '',
            location: '',
            company: '',
            image: image || ''
          });
        } catch (e) {
          console.error(`Error extracting person ${i}:`, e);
        }
      }
    }
    
    if (root === 'jobs') {
      // Extract job results
      const jobElements = await page.$$('.job-search-card');
      console.log(`[Scrape] Found ${jobElements.length} job results`);
      
      for (let i = 0; i < Math.min(jobElements.length, 10); i++) {
        const element = jobElements[i];
        try {
          const title = await page.evaluate((el: any) => {
            const titleEl = el.querySelector('.base-search-card__title');
            return titleEl?.textContent?.trim() || '';
          }, element).catch(() => '');
          
          const link = await page.evaluate((el: any) => {
            const linkEl = el.querySelector('a.base-card__full-link');
            return linkEl?.href || '';
          }, element).catch(() => '');
          
          const subtitle = await page.evaluate((el: any) => {
            const subEl = el.querySelector('.base-search-card__subtitle');
            return subEl?.textContent?.trim() || '';
          }, element).catch(() => '');
          
          const location = await page.evaluate((el: any) => {
            const locEl = el.querySelector('.job-search-card__location');
            return locEl?.textContent?.trim() || '';
          }, element).catch(() => '');
          
          const image = await page.evaluate((el: any) => {
            const imgEl = el.querySelector('.artdeco-entity-lockup__image img');
            return imgEl?.src || '';
          }, element).catch(() => '');
          
          results.push({
            id: `job-${i}`,
            title: title || 'Unknown Job',
            subtitle: subtitle || '',
            description: '',
            url: link || '',
            location: location || '',
            company: subtitle || '',
            image: image || ''
          });
        } catch (e) {
          console.error(`Error extracting job ${i}:`, e);
        }
      }
    }

    await browser.close();
    console.log(`[Scrape] Successfully extracted ${results.length} results`);
    return results;
  } catch (error: any) {
    console.error('[Scrape] LinkedIn scraping error:', error);
    throw error;
  } finally {
    if (browser) {
      await browser.close();
      console.log('[Scrape] Browser closed');
    }
  }
}

