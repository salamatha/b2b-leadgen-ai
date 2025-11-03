import type { NextApiRequest, NextApiResponse } from "next";
import puppeteer from 'puppeteer-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';

// Configure stealth plugin
puppeteer.use(StealthPlugin());

type ScrapeRequest = {
  url: string;
  threadId: string;
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const userId = req.headers['x-user-id'] as string;
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const { url, threadId } = req.body as ScrapeRequest;
  if (!url || !threadId) {
    return res.status(400).json({ error: 'Missing url or threadId' });
  }

  try {
    const { database } = await import('../../../lib/database');
    
    // Get form and session info
    const formResult = await database.query(
      'SELECT selected_session_id, url, title FROM hunter_forms WHERE thread_id = $1 AND user_id = $2',
      [threadId, userId]
    );

    if (formResult.rows.length === 0) {
      return res.status(404).json({ error: 'Form not found' });
    }

    const selectedSessionId = formResult.rows[0].selected_session_id;
    if (!selectedSessionId) {
      return res.status(400).json({ error: 'No LinkedIn session selected' });
    }

    const sessionResult = await database.query(
      'SELECT storage_state, session_name, session_status FROM linkedin_sessions WHERE id = $1 AND user_id = $2',
      [selectedSessionId, userId]
    );

    if (sessionResult.rows.length === 0) {
      return res.status(404).json({ error: 'LinkedIn session not found' });
    }

    const sessionData = sessionResult.rows[0];
    if (sessionData.session_status !== 'active') {
      return res.status(400).json({ error: 'LinkedIn session is not active' });
    }

    const storageState = typeof sessionData.storage_state === 'string' 
      ? JSON.parse(sessionData.storage_state) 
      : sessionData.storage_state;

    const root = detectRoot(url);
    const results = await scrapeLinkedInResults(url, storageState, root);

    res.status(200).json({ 
      success: true, 
      results, 
      root,
      message: `Successfully scraped ${results.length} results` 
    });
  } catch (e: any) {
    console.error('Scrape LinkedIn failed:', e);
    res.status(500).json({ error: e?.message || 'Internal error' });
  }
}

function detectRoot(url: string): string {
  if (url.includes('/search/results/companies/')) return 'companies';
  if (url.includes('/search/results/people/')) return 'people';
  if (url.includes('/jobs/search')) return 'jobs';
  if (url.includes('/search/results/content/')) return 'posts';
  return 'unknown';
}

async function scrapeLinkedInResults(url: string, storageState: any, root: string) {
  let browser: any = null;
  
  try {
    console.log(`[Scrape] Starting stealth scraping for ${root}`);
    console.log(`[Scrape] URL: ${url}`);
    
    // Launch Chrome with advanced stealth configuration
    browser = await puppeteer.launch({
      headless: false, // Visible browser - PhantomBuster style
      defaultViewport: null, // Full screen
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-blink-features=AutomationControlled',
        '--disable-features=IsolateOrigins,site-per-process',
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
        '--disable-extensions',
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
        '--enable-automation',
        '--password-store=basic',
        '--use-mock-keychain',
      ],
      ignoreHTTPSErrors: true,
    });

    const page = await browser.newPage();
    
    // Set extra stealth headers
    await page.setExtraHTTPHeaders({
      'Accept-Language': 'en-US,en;q=0.9',
      'Accept-Encoding': 'gzip, deflate, br',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
      'Connection': 'keep-alive',
      'Upgrade-Insecure-Requests': '1',
    });

    // Restore cookies
    if (storageState.cookies && Array.isArray(storageState.cookies)) {
      console.log(`[Scrape] Setting ${storageState.cookies.length} cookies`);
      await page.setCookie(...storageState.cookies);
    }

    // Navigate with realistic behavior
    console.log(`[Scrape] Navigating to LinkedIn...`);
    await page.goto(url, { 
      waitUntil: 'networkidle2',
      timeout: 60000 
    });
    
    // Wait for page to fully load
    await new Promise(resolve => setTimeout(resolve, 5000));
    
    // Human-like scrolling
    console.log(`[Scrape] Scrolling to load results...`);
    for (let i = 0; i < 10; i++) {
      await page.evaluate(() => {
        window.scrollBy(0, 300);
      });
      await new Promise(resolve => setTimeout(resolve, 1000 + Math.random() * 500));
    }

    // Extract results
    const results: any[] = [];
    
    if (root === 'companies') {
      const elements = await page.$$('li.reusable-search__result-container, .entity-result, ul.search-results__list > li');
      
      console.log(`[Scrape] Found ${elements.length} company elements`);
      
      for (let i = 0; i < Math.min(elements.length, 10); i++) {
        try {
          const element = elements[i];
          
          const title = await page.evaluate((el: any) => {
            const titleEl = el.querySelector('a.app-aware-link, .entity-result__title-text a');
            return titleEl?.textContent?.trim() || '';
          }, element).catch(() => '');
          
          const link = await page.evaluate((el: any) => {
            const linkEl = el.querySelector('a.app-aware-link, .entity-result__title-text a');
            return linkEl?.href || '';
          }, element).catch(() => '');
          
          const subtitle = await page.evaluate((el: any) => {
            const subEl = el.querySelector('.entity-result__primary-subtitle');
            return subEl?.textContent?.trim() || '';
          }, element).catch(() => '');
          
          const description = await page.evaluate((el: any) => {
            const descEl = el.querySelector('.entity-result__summary');
            return descEl?.textContent?.trim() || '';
          }, element).catch(() => '');
          
          if (title) {
            results.push({
              id: `company-${i}`,
              title: title.trim(),
              subtitle: subtitle.trim(),
              description: description.trim(),
              url: link || '',
              location: '',
              image: ''
            });
          }
        } catch (e) {
          console.error(`Error extracting company ${i}:`, e);
        }
      }
    }

    console.log(`[Scrape] Successfully extracted ${results.length} results`);
    return results;
    
  } catch (error) {
    console.error('[Scrape] LinkedIn scraping error:', error);
    throw error;
  } finally {
    if (browser) {
      await browser.close();
      console.log('[Scrape] Browser closed');
    }
  }
}

