import type { NextApiRequest, NextApiResponse } from "next";
import ud from 'undetected-chromedriver';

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
  let driver: any = null;
  
  try {
    console.log(`[Scrape] Starting scraping for ${root}`);
    console.log(`[Scrape] URL: ${url}`);
    
    // Launch undetected Chrome
    driver = await ud.launch({
      headless: false, // Run visible browser for better stealth
      versionMain: 120,
      userDataDir: undefined,
    });

    console.log(`[Scrape] Chrome launched successfully`);

    // Set cookies from storage state
    if (storageState.cookies && Array.isArray(storageState.cookies)) {
      console.log(`[Scrape] Setting ${storageState.cookies.length} cookies`);
      await driver.get('https://www.linkedin.com');
      for (const cookie of storageState.cookies) {
        try {
          await driver.manage().addCookie({
            name: cookie.name,
            value: cookie.value,
            domain: cookie.domain,
            path: cookie.path,
            expiry: cookie.expires,
            secure: cookie.secure,
            httpOnly: cookie.httpOnly
          });
        } catch (e) {
          // Ignore cookie errors
        }
      }
    }

    // Navigate to search URL
    console.log(`[Scrape] Navigating to LinkedIn...`);
    await driver.get(url);
    
    // Wait for page to load
    await new Promise(resolve => setTimeout(resolve, 3000));
    
    // Simulate human behavior - scroll slowly
    console.log(`[Scrape] Scrolling to load results...`);
    for (let i = 0; i < 5; i++) {
      await driver.executeScript('window.scrollTo(0, document.body.scrollHeight);');
      await new Promise(resolve => setTimeout(resolve, 1000));
    }

    // Extract results
    const results: any[] = [];
    
    if (root === 'companies') {
      const elements = await driver.findElements({ 
        css: 'li.reusable-search__result-container, .entity-result, ul.search-results__list > li' 
      });
      
      console.log(`[Scrape] Found ${elements.length} company elements`);
      
      for (let i = 0; i < Math.min(elements.length, 10); i++) {
        try {
          const element = elements[i];
          const title = await element.findElement({ css: 'a.app-aware-link, .entity-result__title-text a' }).then((el: any) => el.getText()).catch(() => '');
          const link = await element.findElement({ css: 'a.app-aware-link, .entity-result__title-text a' }).then((el: any) => el.getAttribute('href')).catch(() => '');
          const subtitle = await element.findElement({ css: '.entity-result__primary-subtitle' }).then((el: any) => el.getText()).catch(() => '');
          const description = await element.findElement({ css: '.entity-result__summary' }).then((el: any) => el.getText()).catch(() => '');
          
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
    } else if (root === 'people') {
      const elements = await driver.findElements({ css: 'li.reusable-search__result-container' });
      
      for (let i = 0; i < Math.min(elements.length, 10); i++) {
        try {
          const element = elements[i];
          const title = await element.findElement({ css: 'a.app-aware-link' }).then((el: any) => el.getText()).catch(() => '');
          const link = await element.findElement({ css: 'a.app-aware-link' }).then((el: any) => el.getAttribute('href')).catch(() => '');
          const subtitle = await element.findElement({ css: '.entity-result__primary-subtitle' }).then((el: any) => el.getText()).catch(() => '');
          
          if (title) {
            results.push({
              id: `person-${i}`,
              title: title.trim(),
              subtitle: subtitle.trim(),
              description: '',
              url: link || '',
              location: '',
              company: '',
              image: ''
            });
          }
        } catch (e) {
          console.error(`Error extracting person ${i}:`, e);
        }
      }
    }

    console.log(`[Scrape] Successfully extracted ${results.length} results`);
    return results;
    
  } catch (error) {
    console.error('[Scrape] LinkedIn scraping error:', error);
    throw error;
  } finally {
    if (driver) {
      await driver.quit();
      console.log('[Scrape] Browser closed');
    }
  }
}

