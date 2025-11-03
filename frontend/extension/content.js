// Detect root by pathname
function detectRoot() {
  const p = location.pathname;
  if (p.startsWith('/search/results/companies')) return 'companies';
  if (p.startsWith('/search/results/people'))   return 'people';
  if (p.startsWith('/search/results/content'))  return 'content';
  if (p.startsWith('/jobs/search') || p.startsWith('/jobs/search-results')) return 'jobs';
  if (p.startsWith('/company/')) return 'company_page';
  if (p.startsWith('/in/'))      return 'profile_page';
  return 'unknown';
}

// Scrapers for search result pages (selectors are intentionally simple; adjust as needed)
function scrapeCompanies() {
  const rows = [...document.querySelectorAll('.reusable-search__result-container')];
  return rows.map(r => {
    const a = r.querySelector('a.app-aware-link');
    const name = a?.innerText?.trim() || null;
    const url = a?.href?.split('?')[0] || null;
    return { name, url, kind: 'company' };
  }).filter(x => x?.url);
}

function scrapePeople() {
  const rows = [...document.querySelectorAll('.reusable-search__result-container')];
  return rows.map(r => {
    const a = r.querySelector('a.app-aware-link');
    const name = a?.innerText?.trim() || null;
    const url = a?.href?.split('?')[0] || null;
    const title = r.querySelector('.entity-result__primary-subtitle')?.innerText?.trim() || null;
    const location = r.querySelector('.entity-result__secondary-subtitle')?.innerText?.trim() || null;
    return { name, url, title, location, kind: 'member' };
  }).filter(x => x?.url);
}

function scrapeJobs() {
  const cards = [...document.querySelectorAll('li div.base-card, .jobs-search-results__list-item')];
  return cards.map(c => {
    const titleEl = c.querySelector('h3');
    const companyEl = c.querySelector('h4 a, h4');
    const locEl = c.querySelector('.job-search-card__location');
    const linkEl = c.querySelector('a.base-card__full-link, a');
    return {
      title: titleEl?.innerText?.trim() || null,
      company: companyEl?.innerText?.trim() || null,
      location: locEl?.innerText?.trim() || null,
      url: linkEl?.href?.split('?')[0] || null,
      kind: 'job'
    };
  }).filter(x => x?.url);
}

function scrape() {
  const root = detectRoot();
  let items = [];
  if (root === 'companies') items = scrapeCompanies();
  else if (root === 'people') items = scrapePeople();
  else if (root === 'jobs') items = scrapeJobs();
  else if (root === 'company_page') {
    // Single company page
    const name = document.querySelector('h1')?.innerText?.trim() || document.title.replace(/ \| LinkedIn.*/,'');
    items = [{ kind: 'company', name, url: location.href.split('?')[0] }];
  } else if (root === 'profile_page') {
    const name = document.querySelector('h1')?.innerText?.trim() || document.title.replace(/ \| LinkedIn.*/,'');
    items = [{ kind: 'member', name, url: location.href.split('?')[0] }];
  }

  return {
    pageUrl: location.href,
    root,
    items
  };
}

// Listen for popup
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'CAPTURE_NOW') {
    const payload = scrape();
    chrome.runtime.sendMessage({ type: 'SCRAPED_RESULTS', payload });
  }
});

