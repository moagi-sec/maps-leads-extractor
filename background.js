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

/**
 * Monetization & Licensing Configuration
 * Supports 'lemonsqueezy', 'gumroad', or 'custom' verification endpoints,
 * plus local developer/reviewer test keys for pre-launch and store review testing.
 */
const MONETIZATION_CONFIG = {
  earlyAccessMode: true, // Set to false once your Lemon Squeezy / Gumroad checkout URL is live
  provider: 'lemonsqueezy', // 'lemonsqueezy' | 'gumroad' | 'custom'
  checkoutUrl: 'https://mapsleads.lemonsqueezy.com/buy/pro-plan',
  gumroadProductId: 'mapsleads-pro',
  customVerifyUrl: 'https://api.mapsleads.app/v1/licenses/verify',
  recheckIntervalMs: 72 * 60 * 60 * 1000, // Re-verify every 72 hours
  testKeys: new Set([
    'PRO-TEST-DEV',
    'PRO-EARLY-ACCESS',
    'MAPSLEADS-PRO-2026'
  ])
};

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
 * Masks a license key for safe UI display (e.g., "PRO-****-****-2026")
 */
function maskLicenseKey(rawKey) {
  if (!rawKey || typeof rawKey !== 'string') return '';
  const clean = rawKey.trim();
  if (clean.length <= 8) return clean.slice(0, 2) + '****' + clean.slice(-2);
  return `${clean.slice(0, 4)}-****-****-${clean.slice(-4)}`;
}

/**
 * Generates or retrieves a unique installation instance ID for license seat binding
 */
async function getOrCreateInstanceId() {
  const { instanceId } = await chrome.storage.local.get('instanceId');
  if (instanceId) return instanceId;
  const newId = 'ml_' + crypto.randomUUID();
  await chrome.storage.local.set({ instanceId: newId });
  return newId;
}

/**
 * Verifies and activates a license key against the configured provider or test keys
 */
async function activateLicenseKey(rawKey) {
  const key = (rawKey || '').trim();
  if (!key || key.length < 6) {
    return { valid: false, error: 'Please enter a valid license key.' };
  }

  const upperKey = key.toUpperCase();

  // 1. Check developer / CWS reviewer bypass test keys
  if (MONETIZATION_CONFIG.testKeys.has(upperKey)) {
    const licenseInfo = {
      key: upperKey,
      maskedKey: maskLicenseKey(upperKey),
      provider: 'test',
      instanceId: 'test-instance',
      activatedAt: Date.now(),
      lastCheckedAt: Date.now(),
      status: 'active'
    };
    await chrome.storage.local.set({ userPlan: 'pro', licenseInfo });
    return { valid: true, licenseInfo };
  }

  // 2. Live Provider Verification
  try {
    const instanceId = await getOrCreateInstanceId();

    if (MONETIZATION_CONFIG.provider === 'lemonsqueezy') {
      const res = await fetch('https://api.lemonsqueezy.com/v1/licenses/activate', {
        method: 'POST',
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: new URLSearchParams({
          license_key: key,
          instance_name: `MapsLeads_${instanceId.slice(0, 12)}`
        })
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok && (data.activated || data.valid || data.license_key?.status === 'active')) {
        const lsInstanceId = data.instance?.id || instanceId;
        const licenseInfo = {
          key,
          maskedKey: maskLicenseKey(key),
          provider: 'lemonsqueezy',
          instanceId: lsInstanceId,
          activatedAt: Date.now(),
          lastCheckedAt: Date.now(),
          status: 'active'
        };
        await chrome.storage.local.set({ userPlan: 'pro', licenseInfo });
        return { valid: true, licenseInfo };
      }
      return {
        valid: false,
        error: data.error || 'Invalid or expired license key.'
      };
    }

    if (MONETIZATION_CONFIG.provider === 'gumroad') {
      const res = await fetch('https://api.gumroad.com/v2/licenses/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          product_id: MONETIZATION_CONFIG.gumroadProductId,
          license_key: key,
          increment_uses_count: 'true'
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && !data.purchase?.refunded && !data.purchase?.chargebacked) {
        const licenseInfo = {
          key,
          maskedKey: maskLicenseKey(key),
          provider: 'gumroad',
          instanceId,
          activatedAt: Date.now(),
          lastCheckedAt: Date.now(),
          status: 'active'
        };
        await chrome.storage.local.set({ userPlan: 'pro', licenseInfo });
        return { valid: true, licenseInfo };
      }
      return {
        valid: false,
        error: data.message || 'Invalid or refunded Gumroad license key.'
      };
    }

    if (MONETIZATION_CONFIG.provider === 'custom') {
      const res = await fetch(MONETIZATION_CONFIG.customVerifyUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ licenseKey: key, instanceId })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.valid) {
        const licenseInfo = {
          key,
          maskedKey: maskLicenseKey(key),
          provider: 'custom',
          instanceId,
          activatedAt: Date.now(),
          lastCheckedAt: Date.now(),
          status: 'active'
        };
        await chrome.storage.local.set({ userPlan: 'pro', licenseInfo });
        return { valid: true, licenseInfo };
      }
      return { valid: false, error: data.error || 'License verification failed.' };
    }
  } catch (err) {
    console.warn('[MapsLeads] License API error:', err);
    return {
      valid: false,
      error: 'Could not reach license server. Check your internet connection.'
    };
  }

  return { valid: false, error: 'Unsupported license configuration.' };
}

/**
 * Periodically re-validates an active license every 72 hours
 */
async function recheckLicenseIfNeeded(licenseInfo) {
  if (!licenseInfo || !licenseInfo.key) return 'free';
  if (licenseInfo.provider === 'test' || MONETIZATION_CONFIG.testKeys.has(licenseInfo.key)) {
    return 'pro';
  }

  const now = Date.now();
  if (licenseInfo.lastCheckedAt && (now - licenseInfo.lastCheckedAt) < MONETIZATION_CONFIG.recheckIntervalMs) {
    return 'pro';
  }

  try {
    if (licenseInfo.provider === 'lemonsqueezy') {
      const bodyParams = { license_key: licenseInfo.key };
      if (licenseInfo.instanceId) bodyParams.instance_id = licenseInfo.instanceId;

      const res = await fetch('https://api.lemonsqueezy.com/v1/licenses/validate', {
        method: 'POST',
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: new URLSearchParams(bodyParams)
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.valid && data.license_key?.status !== 'expired' && data.license_key?.status !== 'disabled') {
        licenseInfo.lastCheckedAt = now;
        await chrome.storage.local.set({ licenseInfo });
        return 'pro';
      } else if (res.status === 400 || res.status === 404 || data.valid === false) {
        await chrome.storage.local.set({ userPlan: 'free', licenseInfo: null });
        return 'free';
      }
    }
  } catch {
    // Offline or transient network issue: fail open so paying users aren't locked out offline
  }

  return 'pro';
}

/**
 * Deactivates the current license key and reverts to Free tier
 */
async function deactivateCurrentLicense() {
  const { licenseInfo } = await chrome.storage.local.get('licenseInfo');
  if (licenseInfo && licenseInfo.provider === 'lemonsqueezy' && licenseInfo.key && licenseInfo.instanceId) {
    try {
      await fetch('https://api.lemonsqueezy.com/v1/licenses/deactivate', {
        method: 'POST',
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: new URLSearchParams({
          license_key: licenseInfo.key,
          instance_id: licenseInfo.instanceId
        })
      });
    } catch {
      // Ignore network failure during local deactivation
    }
  }
  await chrome.storage.local.set({ userPlan: 'free', licenseInfo: null });
}

/**
 * Broadcasts plan changes to any active Google Maps content scripts
 */
async function broadcastPlanUpdate() {
  try {
    const state = await getAppState();
    const tabs = await chrome.tabs.query({ url: '*://*.google.com/maps/*' });
    for (const tab of tabs) {
      if (tab.id) {
        chrome.tabs.sendMessage(tab.id, {
          type: 'PLAN_UPDATED',
          userPlan: state.userPlan,
          dailyUsage: state.dailyUsage,
          freeLimit: FREE_DAILY_LIMIT
        }).catch(() => {});
      }
    }
  } catch {
    // Ignore if no matching tabs
  }
}

/**
 * Loads current plan, license metadata, usage counter, and settings from storage.local
 */
async function getAppState() {
  const data = await chrome.storage.local.get(['userPlan', 'licenseInfo', 'dailyUsage', 'settings']);
  const today = getTodayString();
  let userPlan = data.userPlan || 'free'; // 'free' | 'pro'
  let licenseInfo = data.licenseInfo || null;

  if (userPlan === 'pro' && licenseInfo) {
    userPlan = await recheckLicenseIfNeeded(licenseInfo);
    if (userPlan === 'free') licenseInfo = null;
  }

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

  return { userPlan, licenseInfo, dailyUsage, settings, today };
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
      const { userPlan, licenseInfo, dailyUsage, settings, today } = await getAppState();

      switch (message.type) {
        case 'GET_STATUS': {
          sendResponse({
            success: true,
            userPlan,
            earlyAccessMode: MONETIZATION_CONFIG.earlyAccessMode,
            licenseInfo: licenseInfo ? {
              maskedKey: licenseInfo.maskedKey,
              provider: licenseInfo.provider,
              activatedAt: licenseInfo.activatedAt,
              status: licenseInfo.status
            } : null,
            checkoutUrl: MONETIZATION_CONFIG.checkoutUrl,
            dailyUsage,
            freeLimit: FREE_DAILY_LIMIT,
            settings
          });
          break;
        }

        case 'ACTIVATE_LICENSE': {
          const result = await activateLicenseKey(message.licenseKey);
          if (result.valid) {
            await updateExtensionBadge(dailyUsage.count);
            await broadcastPlanUpdate();
            sendResponse({
              success: true,
              userPlan: 'pro',
              licenseInfo: {
                maskedKey: result.licenseInfo.maskedKey,
                provider: result.licenseInfo.provider,
                activatedAt: result.licenseInfo.activatedAt,
                status: result.licenseInfo.status
              }
            });
          } else {
            sendResponse({
              success: false,
              error: result.error || 'Invalid license key.'
            });
          }
          break;
        }

        case 'DEACTIVATE_LICENSE': {
          await deactivateCurrentLicense();
          await updateExtensionBadge(dailyUsage.count);
          await broadcastPlanUpdate();
          sendResponse({
            success: true,
            userPlan: 'free',
            licenseInfo: null
          });
          break;
        }

        case 'OPEN_CHECKOUT': {
          if (MONETIZATION_CONFIG.earlyAccessMode) {
            const result = await activateLicenseKey('PRO-EARLY-ACCESS');
            await updateExtensionBadge(dailyUsage.count);
            await broadcastPlanUpdate();
            sendResponse({
              success: true,
              earlyAccessActivated: true,
              userPlan: 'pro',
              licenseInfo: result.licenseInfo ? {
                maskedKey: result.licenseInfo.maskedKey,
                provider: result.licenseInfo.provider,
                activatedAt: result.licenseInfo.activatedAt,
                status: result.licenseInfo.status
              } : null
            });
          } else {
            await chrome.tabs.create({ url: MONETIZATION_CONFIG.checkoutUrl });
            sendResponse({ success: true, earlyAccessActivated: false });
          }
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
          await broadcastPlanUpdate();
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
