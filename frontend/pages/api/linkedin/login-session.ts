import type { NextApiRequest, NextApiResponse } from "next";
import { chromium } from 'playwright';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import fs from 'fs';

interface LoginSessionResponse {
  session_id: string;
  login_url: string;
  status: 'started' | 'error';
  message: string;
}

interface LoginSessionRequest {
  session_name: string;
  email?: string;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ error: `Method ${req.method} not allowed` });
  }

  try {
    // Require a valid UUID for user id (prevents DB errors with "undefined")
    const { session_name, email, userId: userIdBody } = req.body as any;
    const userIdHeader = (req.headers['x-user-id'] as string) || '';
    const candidateUserId = userIdHeader || userIdBody || '';
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(candidateUserId);
    if (!isUuid) {
      return res.status(400).json({ error: 'x-user-id header (UUID) is required' });
    }
    const userId = candidateUserId;

    if (!session_name) {
      return res.status(400).json({ error: 'session_name is required' });
    }

    // Generate unique session ID for this login process
    const loginSessionId = uuidv4();
    
    // Create screenshots directory if it doesn't exist
    const screenshotsDir = path.join(process.cwd(), 'public', 'screenshots', 'linkedin-login');
    if (!fs.existsSync(screenshotsDir)) {
      fs.mkdirSync(screenshotsDir, { recursive: true });
    }

    // Start browser session
    const browser = await chromium.launch({ 
      headless: false, // Show browser for user interaction
      args: ['--no-sandbox', '--disable-setuid-sandbox']
    });

    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    });

    const page = await context.newPage();

    // Navigate to LinkedIn login
    await page.goto('https://www.linkedin.com/login', { waitUntil: 'networkidle' });

    // Store session info temporarily (in production, use Redis or similar)
    const sessionInfo = {
      id: loginSessionId,
      userId,
      sessionName: session_name,
      email,
      browserPid: null, // Playwright doesn't expose process() method in this context
      browser,
      context,
      page,
      status: 'waiting_for_login',
      createdAt: new Date().toISOString()
    };

    // In production, store this in Redis with TTL
    // For now, we'll return the session info to the client
    // and the client will poll for completion

    const loginUrl = 'https://www.linkedin.com/login';
    
    // Set up monitoring for login completion and wait for it (with timeout)
    try {
      // Set a timeout for the entire login process (5 minutes)
      const loginTimeout = new Promise((_, reject) => {
        setTimeout(() => reject(new Error('Login timeout - please try again')), 300000);
      });

      await Promise.race([
        monitorLoginCompletion(sessionInfo),
        loginTimeout
      ]);
      
      // Return success after login completion
      res.status(200).json({
        session_id: loginSessionId,
        login_url: loginUrl,
        status: 'completed',
        message: 'LinkedIn login completed successfully. Session saved.',
        instructions: 'Your LinkedIn session has been saved and is ready for use.'
      });
    } catch (loginError) {
      console.error('Login monitoring failed:', loginError);
      
      // Clean up browser on error
      try {
        await sessionInfo.context?.close();
        await sessionInfo.browser?.close();
      } catch (cleanupError) {
        console.error('Error during cleanup:', cleanupError);
      }
      
      res.status(500).json({
        session_id: loginSessionId,
        status: 'error',
        message: loginError instanceof Error ? loginError.message : 'Login process failed or was cancelled.',
        error: loginError instanceof Error ? loginError.message : 'Unknown error'
      });
    }

  } catch (error) {
    console.error('Error starting LinkedIn login session:', error);
    res.status(500).json({ 
      error: 'Failed to start login session',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
}

async function extractLinkedInProfileData(page: any) {
  try {
    // Try multiple signals that indicate the user menu/profile is present
    const candidateSelectors = [
      '[data-test-id="nav-avatar"]',
      'img.global-nav__me-photo',
      'button.global-nav__me',
      'a[data-test-global-nav-link="profile-menu-trigger"]',
      'a[href*="/in/"]'
    ];

    let foundSelector: string | null = null;
    for (const sel of candidateSelectors) {
      try {
        await page.waitForSelector(sel, { timeout: 20000, state: 'visible' });
        foundSelector = sel; break;
      } catch {}
    }

    // If nothing visible yet, navigate to the Me page directly
    if (!foundSelector) {
      try {
        await page.goto('https://www.linkedin.com/me/', { waitUntil: 'domcontentloaded' });
        await page.waitForLoadState('networkidle', { timeout: 20000 });
      } catch {}
    }

    // Extract profile information with multiple fallbacks
    const profileData = await page.evaluate(() => {
      const data: any = {};
      
      // Try nav avatar
      const navAvatar = document.querySelector('[data-test-id="nav-avatar"]');
      if (navAvatar) {
        const nameElement = navAvatar.closest('div')?.querySelector('span[aria-hidden="true"]');
        if (nameElement) data.fullName = nameElement.textContent?.trim() || null;
        const profileImage = navAvatar.querySelector('img') as HTMLImageElement | null;
        if (profileImage) data.profileImageUrl = profileImage.src || null;
        const profileLink = navAvatar.closest('a') as HTMLAnchorElement | null;
        if (profileLink) data.profileUrl = profileLink.href || null;
        const titleElement = navAvatar.closest('div')?.querySelector('span[aria-hidden="true"] + span');
        if (titleElement) data.title = titleElement.textContent?.trim() || null;
      }

      // Fallback: first visible profile link
      if (!data.profileUrl) {
        const a = document.querySelector('a[href*="/in/"]') as HTMLAnchorElement | null;
        if (a) data.profileUrl = a.href;
      }

      // Fallback: OG tags on profile/me pages
      if (!data.fullName) {
        const ogTitle = document.querySelector('meta[property="og:title"]') as HTMLMetaElement | null;
        if (ogTitle?.content) data.fullName = ogTitle.content;
      }
      if (!data.profileImageUrl) {
        const ogImage = document.querySelector('meta[property="og:image"]') as HTMLMetaElement | null;
        if (ogImage?.content) data.profileImageUrl = ogImage.content;
      }

      // Get user ID from profile URL
      if (data.profileUrl) {
        const match = data.profileUrl.match(/\/in\/([^\/]+)/);
        if (match) {
          data.linkedinId = match[1];
        }
      }
      
      return data;
    });
    
    console.log('Extracted LinkedIn profile data:', profileData);
    return profileData;
  } catch (error) {
    console.error('Error extracting LinkedIn profile data:', error);
    return {
      fullName: null,
      profileImageUrl: null,
      profileUrl: null,
      title: null,
      linkedinId: null
    };
  }
}

async function monitorLoginCompletion(sessionInfo: any) {
  try {
    const { page, context } = sessionInfo;
    
    // Wait for successful login (URL change to any logged-in landing)
    await page.waitForURL(/https:\/\/www\.linkedin\.com\/(feed|mynetwork|notifications)\/?/, { timeout: 300000 }); // 5 minutes timeout
    // Give the page a moment to settle
    await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});

    // Extract LinkedIn profile data
    const profileData = await extractLinkedInProfileData(page);

    // Get storage state
    const storageState = await context.storageState();

    // Save session to database (with fallback)
    try {
      const { database } = await import('../../../lib/database');
      
      const result = await database.query(`
        INSERT INTO linkedin_sessions (user_id, session_name, email, storage_state, session_status, expires_at, profile_data)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING id, created_at
      `, [
        sessionInfo.userId,
        sessionInfo.sessionName,
        sessionInfo.email || null,
        JSON.stringify(storageState),
        'active',
        new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
        JSON.stringify(profileData)
      ]);

      const sessionId = result.rows[0].id;

      console.log(`LinkedIn session saved to database: ${sessionId}`);
    } catch (dbError) {
      console.log('Database not available, saving session data to file instead...');
      
      // Fallback: save session data to a JSON file
      const sessionData = {
        id: sessionInfo.id,
        userId: sessionInfo.userId,
        sessionName: sessionInfo.sessionName,
        email: sessionInfo.email,
        storageState,
        profileData,
        sessionStatus: 'active',
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        createdAt: new Date().toISOString()
      };

      const fs = await import('fs');
      const sessionFilePath = path.join(process.cwd(), 'public', 'sessions', `${sessionInfo.id}.json`);
      
      // Ensure directory exists
      const sessionDir = path.dirname(sessionFilePath);
      if (!fs.existsSync(sessionDir)) {
        fs.mkdirSync(sessionDir, { recursive: true });
      }
      
      fs.writeFileSync(sessionFilePath, JSON.stringify(sessionData, null, 2));
      console.log(`LinkedIn session saved to file: ${sessionFilePath}`);
    }

    // Close browser
    await context.close();
    await sessionInfo.browser?.close();

    console.log(`LinkedIn login session completed successfully: ${sessionInfo.sessionName}`);

  } catch (error) {
    console.error('Error monitoring login completion:', error);
    
    // Clean up on error
    try {
      await sessionInfo.context?.close();
      await sessionInfo.browser?.close();
    } catch (cleanupError) {
      console.error('Error during cleanup:', cleanupError);
    }
  }
}
