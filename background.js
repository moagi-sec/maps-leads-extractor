/**
 * background.js - Background Service Worker for MapsLeads
 * 
 * Handles:
 * 1. Background web fetching and email/social link extraction for leads
 * 2. Daily extraction quota enforcement (Free: 25/day, Pro: Unlimited)
 * 3. Settings persistence and extension badge counter updates
 * 4. Manifest V3 service worker lifecycle compliance
 */

const FREE_DAILY_LIMIT = 25;
const FETCH_TIMEOUT_MS = 7500;

// Junk email extensions and binary assets to reject
const JUNK_EXTENSIONS = new Set([
  'png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'bmp', 'ico',
  'css', 'js', 'json', 'woff', 'woff2', 'ttf', 'eot', 'mp4',
  'webm', 'mp3', 'wav', 'pdf', 'zip', 'gz', 'xml'
]);

// Dummy, placeholder, and infrastructure domains to reject
const JUNK_DOMAINS = new Set([
  'example.com', 'domain.com', 'yoursite.com', 'mysite.com',
  'email.com', 'test.com', 'sentry.io', 'wixpress.com',
  'cloudflare.com', 'gravatar.com', 'schema.org', 'w3.org',
  'wordpress.org', 'github.com', 'googleapis.com', 'google.com',
  'maps.google.com', 'gstatic.com', 'facebook.com', 'twitter.com',
  'instagram.com', 'linkedin.com'
]);

// Generic junk prefixes
const JUNK_PREFIXES = new Set([
  'noreply', 'no-reply', 'mailer-daemon', 'postmaster',
  'abuse', 'root', 'support-email', 'placeholder'
]);

/**
 * Returns today's date formatted as YYYY-MM-DD
 */
function getTodayString() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Loads current plan, usage counter, and settings from storage.local
 */
async function getAppState() {
  const data = await chrome.storage.local.get(['userPlan', 'dailyUsage', 'settings']);
  const today = getTodayString();
  const userPlan = data.userPlan || 'free'; // 'free' | 'pro'

  let dailyUsage = data.dailyUsage || { date: today, count: 0 };
  if (dailyUsage.date !== today) {
    dailyUsage = { date: today, count: 0 };
    await chrome.storage.local.set({ dailyUsage });
  }

  const settings = data.settings || {
    includeSocial: true,
    filterNoWebsite: false,
    deepSearch: true
  };

  return { userPlan, dailyUsage, settings, today };
}

/**
 * Increments daily usage counter in storage
 */
async function incrementUsage() {
  const { dailyUsage, today } = await getAppState();
  let newCount = (dailyUsage.date === today ? dailyUsage.count : 0) + 1;
  const updatedUsage = { date: today, count: newCount };
  await chrome.storage.local.set({ dailyUsage: updatedUsage });
  await updateExtensionBadge(newCount);
  return newCount;
}

/**
 * Updates extension action badge text
 */
async function updateExtensionBadge(count) {
  try {
    const { userPlan } = await getAppState();
    if (userPlan === 'pro') {
      await chrome.action.setBadgeText({ text: 'PRO' });
      await chrome.action.setBadgeBackgroundColor({ color: '#10B981' }); // Emerald
    } else {
      const text = count > 0 ? String(count) : '';
      await chrome.action.setBadgeText({ text });
      await chrome.action.setBadgeBackgroundColor({ color: '#059669' });
    }
  } catch (err) {
    console.warn('[MapsLeads] Could not set badge:', err);
  }
}

/**
 * Normalizes a raw business website URL
 */
function normalizeUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  let url = rawUrl.trim();
  if (url.startsWith('//')) url = 'https:' + url;
  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    url = 'https://' + url;
  }
  try {
    const parsed = new URL(url);
    if (!['http:', 'https:'].includes(parsed.protocol)) return null;
    return parsed.href;
  } catch {
    return null;
  }
}

/**
 * Fetches HTML content with an explicit timeout
 */
async function fetchWithTimeout(url, timeoutMs = FETCH_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      },
      mode: 'cors',
      credentials: 'omit',
      redirect: 'follow'
    });
    clearTimeout(timer);
    if (!response.ok) return null;
    const text = await response.text();
    return text;
  } catch (err) {
    clearTimeout(timer);
    return null;
  }
}

/**
 * Cleans and filters extracted emails
 */
function cleanEmail(rawEmail) {
  if (!rawEmail) return null;
  let email = rawEmail.trim().toLowerCase();
  
  // Strip trailing punctuation
  email = email.replace(/^[<(\['"]+|[>)\],;:'".]+$/g, '');

  if (!email.includes('@') || email.length < 6 || email.length > 80) return null;

  const [localPart, domainPart] = email.split('@');
  if (!localPart || !domainPart || !domainPart.includes('.')) return null;

  const ext = domainPart.split('.').pop();
  if (JUNK_EXTENSIONS.has(ext)) return null;
  if (JUNK_DOMAINS.has(domainPart)) return null;
  if (JUNK_PREFIXES.has(localPart)) return null;

  // Reject UUID or numeric hex hashes in local part
  if (/^[a-f0-9]{16,}$/i.test(localPart)) return null;

  // Basic regex validation
  const validRegex = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;
  return validRegex.test(email) ? email : null;
}

/**
 * Extracts emails and social media profiles from HTML content
 */
function extractFromHtml(html, baseUrl, includeSocial = true) {
  const emails = new Set();
  const socials = {
    instagram: '',
    facebook: '',
    linkedin: '',
    twitter: ''
  };

  if (!html || typeof html !== 'string') {
    return { emails: [], socials };
  }

  // 1. Find mailto: links
  const mailtoRegex = /mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi;
  let match;
  while ((match = mailtoRegex.exec(html)) !== null) {
    const cleaned = cleanEmail(match[1]);
    if (cleaned) emails.add(cleaned);
  }

  // 2. Generic regex email search
  const textEmailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  while ((match = textEmailRegex.exec(html)) !== null) {
    const cleaned = cleanEmail(match[0]);
    if (cleaned) emails.add(cleaned);
  }

  // 3. Social media links extraction
  if (includeSocial) {
    const hrefRegex = /href=["'](https?:\/\/[^"'>\s]+)["']/gi;
    while ((match = hrefRegex.exec(html)) !== null) {
      const link = match[1];
      try {
        const parsed = new URL(link);
        const host = parsed.hostname.toLowerCase();
        const path = parsed.pathname.toLowerCase();

        // Instagram
        if (!socials.instagram && (host.includes('instagram.com') || host.includes('instagr.am'))) {
          if (!path.includes('/p/') && !path.includes('/explore/') && path.length > 2) {
            socials.instagram = link;
          }
        }
        // Facebook
        if (!socials.facebook && (host.includes('facebook.com') || host.includes('fb.com'))) {
          if (!path.includes('/sharer') && !path.includes('/share') && !path.includes('/login') && path.length > 2) {
            socials.facebook = link;
          }
        }
        // LinkedIn
        if (!socials.linkedin && host.includes('linkedin.com')) {
          if ((path.includes('/company/') || path.includes('/in/')) && path.length > 4) {
            socials.linkedin = link;
          }
        }
        // Twitter / X
        if (!socials.twitter && (host.includes('twitter.com') || host.includes('x.com'))) {
          if (!path.includes('/intent') && !path.includes('/share') && path.length > 2) {
            socials.twitter = link;
          }
        }
      } catch {
        // Ignore invalid URLs
      }
    }
  }

  return {
    emails: Array.from(emails),
    socials
  };
}

/**
 * Searches a business website and potential subpages (/contact, /about)
 */
async function scrapeBusinessWebsite(rawUrl, options = { deepSearch: true, includeSocial: true }) {
  const normalized = normalizeUrl(rawUrl);
  if (!normalized) {
    return {
      success: false,
      error: 'Invalid URL',
      emails: [],
      socials: { instagram: '', facebook: '', linkedin: '', twitter: '' }
    };
  }

  const allEmails = new Set();
  const socials = { instagram: '', facebook: '', linkedin: '', twitter: '' };

  // Fetch Homepage
  const homeHtml = await fetchWithTimeout(normalized);
  if (homeHtml) {
    const homeExtracted = extractFromHtml(homeHtml, normalized, options.includeSocial);
    homeExtracted.emails.forEach(e => allEmails.add(e));
    Object.assign(socials, homeExtracted.socials);
  }

  // Deep Search: inspect /contact or /about if fewer than 2 emails found
  if (options.deepSearch && allEmails.size < 2) {
    try {
      const parsedBase = new URL(normalized);
      const origin = parsedBase.origin;
      const subpaths = ['/contact', '/contact-us', '/about', '/about-us'];

      // Attempt subpaths sequentially to avoid overwhelming target site
      for (const path of subpaths) {
        if (allEmails.size >= 2) break;
        const subUrl = `${origin}${path}`;
        const subHtml = await fetchWithTimeout(subUrl, 4000);
        if (subHtml) {
          const subExtracted = extractFromHtml(subHtml, subUrl, options.includeSocial);
          subExtracted.emails.forEach(e => allEmails.add(e));
          if (!socials.instagram && subExtracted.socials.instagram) socials.instagram = subExtracted.socials.instagram;
          if (!socials.facebook && subExtracted.socials.facebook) socials.facebook = subExtracted.socials.facebook;
          if (!socials.linkedin && subExtracted.socials.linkedin) socials.linkedin = subExtracted.socials.linkedin;
        }
      }
    } catch (err) {
      console.warn('[MapsLeads] Deep search error:', err);
    }
  }

  return {
    success: true,
    emails: Array.from(allEmails),
    socials
  };
}

/**
 * Service Worker Event Listeners
 */

// Initialize defaults on extension install
chrome.runtime.onInstalled.addListener(async () => {
  const { userPlan, dailyUsage, settings } = await getAppState();
  await updateExtensionBadge(dailyUsage.count);
  console.log('[MapsLeads] Extension installed and initialized successfully.');
});

// Main Message passing dispatcher
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    try {
      const { userPlan, dailyUsage, settings, today } = await getAppState();

      switch (message.type) {
        case 'GET_STATUS': {
          sendResponse({
            success: true,
            userPlan,
            dailyUsage,
            freeLimit: FREE_DAILY_LIMIT,
            settings
          });
          break;
        }

        case 'SAVE_SETTINGS': {
          const newSettings = Object.assign({}, settings, message.settings || {});
          await chrome.storage.local.set({ settings: newSettings });
          sendResponse({ success: true, settings: newSettings });
          break;
        }

        case 'SET_PLAN': {
          const newPlan = message.plan === 'pro' ? 'pro' : 'free';
          await chrome.storage.local.set({ userPlan: newPlan });
          await updateExtensionBadge(dailyUsage.count);
          sendResponse({ success: true, userPlan: newPlan });
          break;
        }

        case 'ENRICH_SINGLE_LEAD': {
          // Check daily quota
          if (userPlan === 'free' && dailyUsage.count >= FREE_DAILY_LIMIT) {
            sendResponse({
              success: false,
              limitReached: true,
              message: `Free daily limit (${FREE_DAILY_LIMIT} leads) reached. Upgrade to Pro for unlimited leads.`
            });
            break;
          }

          const url = message.url;
          const scrapeResult = await scrapeBusinessWebsite(url, {
            deepSearch: settings.deepSearch,
            includeSocial: settings.includeSocial
          });

          // Increment usage if successful scrape occurred
          const count = await incrementUsage();

          sendResponse({
            success: true,
            data: scrapeResult,
            dailyUsage: { date: today, count },
            userPlan
          });
          break;
        }

        case 'ENRICH_BATCH_LEADS': {
          const leads = message.leads || [];
          const results = [];
          let currentCount = dailyUsage.count;
          let limitHit = false;

          for (const lead of leads) {
            if (userPlan === 'free' && currentCount >= FREE_DAILY_LIMIT) {
              limitHit = true;
              break;
            }

            if (lead.website) {
              const scrapeResult = await scrapeBusinessWebsite(lead.website, {
                deepSearch: settings.deepSearch,
                includeSocial: settings.includeSocial
              });
              currentCount = await incrementUsage();
              results.push({
                ...lead,
                email: scrapeResult.emails[0] || '',
                allEmails: scrapeResult.emails.join(', '),
                instagram: scrapeResult.socials.instagram || '',
                facebook: scrapeResult.socials.facebook || '',
                linkedin: scrapeResult.socials.linkedin || '',
                twitter: scrapeResult.socials.twitter || '',
                enriched: true
              });
            } else {
              results.push({
                ...lead,
                email: '',
                allEmails: '',
                instagram: '',
                facebook: '',
                linkedin: '',
                twitter: '',
                enriched: false
              });
            }
          }

          sendResponse({
            success: true,
            enrichedLeads: results,
            limitReached: limitHit,
            dailyUsage: { date: today, count: currentCount },
            userPlan
          });
          break;
        }

        default:
          sendResponse({ success: false, error: 'Unknown message type' });
      }
    } catch (err) {
      console.error('[MapsLeads] Error handling message:', err);
      sendResponse({ success: false, error: err.message });
    }
  })();

  return true; // Keep message channel open for async response
});
