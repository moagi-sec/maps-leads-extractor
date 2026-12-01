/**
 * background.js - Background Service Worker for MapsLeads
 *
 * Handles:
 * 1. Background web fetching and email/social link extraction for leads
 *    (Cloudflare email decoding, homepage contact-link discovery, smart primary email ranking)
 * 2. Daily extraction quota enforcement (Free: 25/day, Pro: Unlimited)
 * 3. Settings persistence, cross-tab broadcasting, and extension badge updates
 * 4. Manifest V3 service worker lifecycle compliance
 */

const FREE_DAILY_LIMIT = 25;
const FETCH_TIMEOUT_MS = 7500;
const SUBPAGE_TIMEOUT_MS = 4500;
const LICENSE_TIMEOUT_MS = 8000;
const MAX_HTML_BYTES = 512 * 1024; // 512 KB cap per page to protect SW memory & regex perf
const MAX_SUBPAGES = 4;

// Promise queue to serialize concurrent daily usage increments inside the service worker
let usageUpdateQueue = Promise.resolve();

// All Google Maps domains declared in manifest.json content_scripts
const GOOGLE_MAPS_URL_PATTERNS = [
  '*://*.google.com/maps/*',
  '*://*.google.co.uk/maps/*',
  '*://*.google.ca/maps/*',
  '*://*.google.com.au/maps/*',
  '*://*.google.de/maps/*',
  '*://*.google.fr/maps/*',
  '*://*.google.it/maps/*',
  '*://*.google.es/maps/*',
  '*://*.google.co.in/maps/*',
  '*://*.google.co.jp/maps/*',
  '*://*.google.co.za/maps/*',
  '*://*.google.com.br/maps/*',
  '*://*.google.nl/maps/*'
];

const DEFAULT_SETTINGS = {
  includeSocial: true,
  filterNoWebsite: false,
  deepSearch: true,
  minRating: 0
};

/**
 * Monetization & Licensing Configuration
 * Currently configured for an automatic 30-Day Free Pro Trial for all users
 * (no checkout provider required yet). Set checkoutEnabled: true and configure
 * provider/checkoutUrl once a billing provider (e.g. Lemon Squeezy, Gumroad, Paddle) is live.
 */
const MONETIZATION_CONFIG = {
  trialMode: true,
  trialDurationDays: 30,
  checkoutEnabled: false, // Set to true once your live checkout URL is active
  provider: 'lemonsqueezy', // 'lemonsqueezy' | 'gumroad' | 'custom'
  checkoutUrl: '',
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
  'png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'bmp', 'ico', 'avif',
  'css', 'js', 'mjs', 'cjs', 'json', 'map', 'woff', 'woff2', 'ttf', 'eot', 'otf',
  'mp4', 'webm', 'mp3', 'wav', 'ogg', 'pdf', 'zip', 'gz', 'xml', 'txt'
]);

// Dummy, placeholder, and infrastructure domains to reject
const JUNK_DOMAINS = new Set([
  'example.com', 'example.org', 'example.net', 'domain.com', 'domain.tld',
  'yoursite.com', 'yourcompany.com', 'company.com', 'mysite.com', 'mysite.org',
  'email.com', 'email.tld', 'test.com', 'sentry.io', 'sentry-next.wixpress.com',
  'wixpress.com', 'wix.com', 'squarespace.com', 'shopify.com', 'godaddy.com',
  'cloudflare.com', 'gravatar.com', 'schema.org', 'w3.org', 'ietf.org',
  'wordpress.org', 'github.com', 'googleapis.com', 'google.com', 'googletagmanager.com',
  'maps.google.com', 'gstatic.com', 'doubleclick.net', 'facebook.com', 'twitter.com',
  'instagram.com', 'linkedin.com', 'amazonaws.com', 'cloudfront.net', 'jsdelivr.net',
  'unpkg.com', 'fontawesome.com', 'typekit.net', 'jquery.com', 'reactjs.org'
]);

// Generic junk prefixes
const JUNK_PREFIXES = new Set([
  'noreply', 'no-reply', 'donotreply', 'do-not-reply', 'mailer-daemon',
  'postmaster', 'abuse', 'root', 'support-email', 'placeholder', 'webmaster',
  'privacy', 'legal', 'dmca', 'security', 'hostmaster'
]);

// Preferred business outreach prefixes (ordered by priority)
const PREFERRED_EMAIL_PREFIXES = [
  'info', 'contact', 'hello', 'sales', 'office', 'bookings', 'booking',
  'enquiries', 'inquiries', 'inquiry', 'enquiry', 'support', 'help',
  'team', 'admin', 'mail', 'service', 'services', 'quotes', 'quote', 'hi'
];

// Keywords for discovering contact/about links from homepage HTML (multi-language)
const CONTACT_LINK_KEYWORDS = [
  'contact', 'about', 'reach', 'get-in-touch', 'touch', 'team',
  'connect', 'inquiry', 'enquiry', 'impressum', 'kontakt',
  'contacto', 'contato', 'propos', 'chi-siamo', 'contatti'
];

/**
 * Returns today's date formatted as YYYY-MM-DD (local time)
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
 * Performs a fetch with an AbortController timeout and safely parses JSON
 */
async function fetchJsonWithTimeout(url, options = {}, timeoutMs = LICENSE_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    const data = await res.json().catch(() => ({}));
    return { res, data };
  } finally {
    clearTimeout(timer);
  }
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
      const { res, data } = await fetchJsonWithTimeout('https://api.lemonsqueezy.com/v1/licenses/activate', {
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
      const { res, data } = await fetchJsonWithTimeout('https://api.gumroad.com/v2/licenses/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          product_id: MONETIZATION_CONFIG.gumroadProductId,
          license_key: key,
          increment_uses_count: 'true'
        })
      });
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
      const { res, data } = await fetchJsonWithTimeout(MONETIZATION_CONFIG.customVerifyUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ licenseKey: key, instanceId })
      });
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
 * Periodically re-validates an active license every 72 hours across all providers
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

      const { res, data } = await fetchJsonWithTimeout('https://api.lemonsqueezy.com/v1/licenses/validate', {
        method: 'POST',
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: new URLSearchParams(bodyParams)
      });
      if (res.ok && data.valid && data.license_key?.status !== 'expired' && data.license_key?.status !== 'disabled') {
        licenseInfo.lastCheckedAt = now;
        await chrome.storage.local.set({ licenseInfo });
        return 'pro';
      } else if (res.status === 400 || res.status === 404 || data.valid === false) {
        await chrome.storage.local.set({ userPlan: 'free', licenseInfo: null });
        return 'free';
      }
    } else if (licenseInfo.provider === 'gumroad') {
      const { res, data } = await fetchJsonWithTimeout('https://api.gumroad.com/v2/licenses/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          product_id: MONETIZATION_CONFIG.gumroadProductId,
          license_key: licenseInfo.key,
          increment_uses_count: 'false'
        })
      });
      const isCancelled = Boolean(data.purchase?.refunded || data.purchase?.chargebacked || data.purchase?.subscription_ended_at);
      if (res.ok && data.success && !isCancelled) {
        licenseInfo.lastCheckedAt = now;
        await chrome.storage.local.set({ licenseInfo });
        return 'pro';
      } else if (res.status === 400 || res.status === 404 || data.success === false || isCancelled) {
        await chrome.storage.local.set({ userPlan: 'free', licenseInfo: null });
        return 'free';
      }
    } else if (licenseInfo.provider === 'custom') {
      const { res, data } = await fetchJsonWithTimeout(MONETIZATION_CONFIG.customVerifyUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ licenseKey: licenseInfo.key, instanceId: licenseInfo.instanceId })
      });
      if (res.ok && data.valid) {
        licenseInfo.lastCheckedAt = now;
        await chrome.storage.local.set({ licenseInfo });
        return 'pro';
      } else if (res.status === 400 || res.status === 401 || res.status === 403 || res.status === 404 || data.valid === false) {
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
 * Computes normalized trial status from stored trial timestamps
 */
function computeTrialStatus(trialInfo, now = Date.now()) {
  if (!trialInfo || !trialInfo.startedAt || !trialInfo.expiresAt) {
    return { active: false, expired: false, daysRemaining: 0, startedAt: null, expiresAt: null };
  }
  const msRemaining = trialInfo.expiresAt - now;
  const active = msRemaining > 0;
  const daysRemaining = active ? Math.max(1, Math.ceil(msRemaining / (24 * 60 * 60 * 1000))) : 0;
  return {
    active,
    expired: !active,
    daysRemaining,
    startedAt: trialInfo.startedAt,
    expiresAt: trialInfo.expiresAt
  };
}

/**
 * Broadcasts plan, trial, usage, and settings changes to all active Google Maps tabs (all regional domains)
 */
async function broadcastStateUpdate(providedState = null) {
  try {
    const state = providedState || await getAppState();
    const tabs = await chrome.tabs.query({ url: GOOGLE_MAPS_URL_PATTERNS });
    await Promise.all(
      tabs
        .filter(tab => Boolean(tab.id))
        .map(async (tab) => {
          try {
            await chrome.tabs.sendMessage(tab.id, {
              type: 'STATE_UPDATED',
              userPlan: state.userPlan,
              planSource: state.planSource,
              trialStatus: state.trialStatus,
              checkoutEnabled: MONETIZATION_CONFIG.checkoutEnabled,
              dailyUsage: state.dailyUsage,
              freeLimit: FREE_DAILY_LIMIT,
              settings: state.settings
            });
          } catch {
            // Content script may not be loaded in tab yet
          }
        })
    );
  } catch {
    // Ignore if no matching tabs
  }
}

/**
 * Loads current plan, 30-day trial status, license metadata, usage counter, and settings from storage.local
 */
async function getAppState() {
  const data = await chrome.storage.local.get(['userPlan', 'licenseInfo', 'trialInfo', 'dailyUsage', 'settings']);
  const today = getTodayString();
  const now = Date.now();

  // Initialize automatic 30-day free Pro trial once per installation
  let trialInfo = data.trialInfo || null;
  if (MONETIZATION_CONFIG.trialMode && !trialInfo) {
    const durationMs = MONETIZATION_CONFIG.trialDurationDays * 24 * 60 * 60 * 1000;
    trialInfo = {
      startedAt: now,
      expiresAt: now + durationMs,
      durationDays: MONETIZATION_CONFIG.trialDurationDays
    };
    await chrome.storage.local.set({ trialInfo });
  }

  const trialStatus = computeTrialStatus(trialInfo, now);

  let licenseInfo = data.licenseInfo || null;
  let hasValidLicense = false;
  if (data.userPlan === 'pro' && licenseInfo) {
    const verifiedPlan = await recheckLicenseIfNeeded(licenseInfo);
    if (verifiedPlan === 'pro') {
      hasValidLicense = true;
    } else {
      licenseInfo = null;
    }
  }

  // Resolve effective plan: verified license > active 30-day trial > free tier (25/day)
  let userPlan = 'free';
  let planSource = 'free'; // 'license' | 'trial' | 'free'
  if (hasValidLicense) {
    userPlan = 'pro';
    planSource = 'license';
  } else if (MONETIZATION_CONFIG.trialMode && trialStatus.active) {
    userPlan = 'pro';
    planSource = 'trial';
  }

  let dailyUsage = data.dailyUsage || { date: today, count: 0 };
  if (dailyUsage.date !== today) {
    dailyUsage = { date: today, count: 0 };
    await chrome.storage.local.set({ dailyUsage });
  }

  const settings = {
    ...DEFAULT_SETTINGS,
    ...(data.settings || {})
  };

  return { userPlan, planSource, trialStatus, licenseInfo, dailyUsage, settings, today };
}

/**
 * Increments daily usage counter in storage (serialized to prevent lost updates under concurrency)
 */
function incrementUsage() {
  const run = async () => {
    const state = await getAppState();
    const newCount = (state.dailyUsage.date === state.today ? state.dailyUsage.count : 0) + 1;
    const updatedUsage = { date: state.today, count: newCount };
    await chrome.storage.local.set({ dailyUsage: updatedUsage });
    await updateExtensionBadge(newCount, state);
    return newCount;
  };
  const next = usageUpdateQueue.then(run, run);
  usageUpdateQueue = next.catch(() => {});
  return next;
}

/**
 * Updates extension action badge text
 */
async function updateExtensionBadge(count, stateOverride = null) {
  try {
    const state = stateOverride || await getAppState();
    if (state.planSource === 'license') {
      await chrome.action.setBadgeText({ text: 'PRO' });
      await chrome.action.setBadgeBackgroundColor({ color: '#10B981' });
    } else if (state.planSource === 'trial') {
      const days = state.trialStatus?.daysRemaining || 1;
      await chrome.action.setBadgeText({ text: `${days}d` });
      await chrome.action.setBadgeBackgroundColor({ color: '#10B981' });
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
 * Detects loopback, link-local, or private network hostnames to prevent local-network probing
 */
function isPrivateOrLocalHost(hostname) {
  if (!hostname) return true;
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h === '0.0.0.0' || h === '::1') {
    return true;
  }
  if (/^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h)) {
    return true;
  }
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(h)) {
    return true;
  }
  if (/^(fc|fd|fe80:)/i.test(h)) {
    return true;
  }
  return false;
}

/**
 * Normalizes a raw business website URL (rejecting non-HTTP(S) and local/private targets)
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
    if (isPrivateOrLocalHost(parsed.hostname)) return null;
    return parsed.href;
  } catch {
    return null;
  }
}

/**
 * Extracts root domain (e.g. "acmeplumbing.com" from "www.acmeplumbing.com")
 */
function getRootDomain(hostname) {
  if (!hostname) return '';
  const clean = hostname.toLowerCase().replace(/^www\./, '');
  const parts = clean.split('.');
  if (parts.length <= 2) return clean;
  // Handle common two-part ccTLDs like .co.uk, .com.au, .co.za
  const lastTwo = parts.slice(-2).join('.');
  const twoPartTlds = new Set(['co.uk', 'com.au', 'co.za', 'co.nz', 'com.br', 'co.in', 'co.jp', 'org.uk']);
  if (twoPartTlds.has(lastTwo) && parts.length >= 3) {
    return parts.slice(-3).join('.');
  }
  return lastTwo;
}

/**
 * Fetches HTML content with timeout (covering headers + body streaming), Content-Type validation, and byte-size cap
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
      credentials: 'omit',
      redirect: 'follow'
    });

    if (!response.ok) {
      return { ok: false, status: response.status, html: null, finalUrl: url };
    }

    // Reject binary or non-markup responses (PDFs, images, downloads, etc.)
    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (
      contentType &&
      !contentType.includes('text/html') &&
      !contentType.includes('application/xhtml') &&
      !contentType.includes('text/plain') &&
      !contentType.includes('application/xml') &&
      !contentType.includes('text/xml')
    ) {
      return { ok: false, status: response.status, html: null, finalUrl: response.url || url };
    }

    // Stream with a byte cap so massive HTML dumps cannot stall the service worker
    let text = '';
    if (response.body && typeof response.body.getReader === 'function') {
      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8', { fatal: false });
      let bytesRead = 0;

      while (bytesRead < MAX_HTML_BYTES) {
        const { done, value } = await reader.read();
        if (done) break;
        bytesRead += value.byteLength;
        text += decoder.decode(value, { stream: true });
      }
      text += decoder.decode();
      try {
        await reader.cancel();
      } catch {
        // Ignore cancel errors
      }
    } else {
      text = (await response.text()).slice(0, MAX_HTML_BYTES);
    }

    return { ok: true, status: response.status, html: text, finalUrl: response.url || url };
  } catch {
    return { ok: false, status: 0, html: null, finalUrl: url };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Decodes Cloudflare email protection hex string (data-cfemail / #hash)
 */
function decodeCloudflareEmail(hexString) {
  if (!hexString || typeof hexString !== 'string' || hexString.length < 4 || hexString.length % 2 !== 0) {
    return null;
  }
  try {
    const key = parseInt(hexString.slice(0, 2), 16);
    if (Number.isNaN(key)) return null;
    let decoded = '';
    for (let i = 2; i < hexString.length; i += 2) {
      const charCode = parseInt(hexString.slice(i, i + 2), 16) ^ key;
      decoded += String.fromCharCode(charCode);
    }
    return decoded;
  } catch {
    return null;
  }
}

/**
 * Cleans and filters extracted emails
 */
function cleanEmail(rawEmail) {
  if (!rawEmail) return null;
  let email = rawEmail.trim();

  // Decode common URL / HTML entity encodings
  try {
    if (email.includes('%')) {
      email = decodeURIComponent(email);
    }
  } catch {
    // Ignore malformed URI sequences
  }
  email = email
    .replace(/&#64;|&#x40;/gi, '@')
    .replace(/&#46;|&#x2e;/gi, '.')
    .split('?')[0] // Strip mailto query strings (?subject=...)
    .trim()
    .toLowerCase();

  // Strip surrounding punctuation
  email = email.replace(/^[<(\['"]+|[>)\],;:'".]+$/g, '');

  if (!email.includes('@') || email.length < 6 || email.length > 80) return null;

  const parts = email.split('@');
  if (parts.length !== 2) return null;
  const [localPart, domainPart] = parts;
  if (!localPart || !domainPart || !domainPart.includes('.')) return null;

  // Reject retina image names (e.g. logo@2x.png) and invalid double dots
  if (localPart.includes('..') || domainPart.includes('..')) return null;

  const ext = domainPart.split('.').pop();
  if (!ext || ext.length < 2 || ext.length > 12 || /^\d+$/.test(ext)) return null;
  if (JUNK_EXTENSIONS.has(ext)) return null;
  if (JUNK_DOMAINS.has(domainPart) || JUNK_DOMAINS.has(getRootDomain(domainPart))) return null;
  if (JUNK_PREFIXES.has(localPart)) return null;

  // Reject UUID or long hex hashes in local part
  if (/^[a-f0-9]{16,}$/i.test(localPart)) return null;
  // Reject CSS/JS retina suffixes like icon@2x.png or banner@3x.jpg
  if (/^\d+x\./i.test(domainPart)) return null;

  const validRegex = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,12}$/i;
  return validRegex.test(email) ? email : null;
}

/**
 * Ranks extracted emails so the best outreach email is first (Primary Email)
 */
function rankEmails(emailList, siteHostname = '') {
  const siteRoot = getRootDomain(siteHostname);

  function scoreEmail(email) {
    const [localPart, domainPart] = email.split('@');
    const emailRoot = getRootDomain(domainPart);
    let score = 0;

    // Strong boost if email domain matches business website domain
    if (siteRoot && emailRoot === siteRoot) {
      score += 50;
    }

    // Boost preferred business contact prefixes
    const prefIndex = PREFERRED_EMAIL_PREFIXES.indexOf(localPart);
    if (prefIndex !== -1) {
      score += 30 - Math.min(prefIndex, 20);
    }

    // Mild preference for shorter, cleaner local parts without many digits
    if (!/\d{4,}/.test(localPart)) score += 5;
    if (localPart.length <= 16) score += 3;

    return score;
  }

  return [...emailList].sort((a, b) => scoreEmail(b) - scoreEmail(a));
}

/**
 * Normalizes a discovered social URL (resolving protocol-relative links and stripping tracking params)
 */
function normalizeSocialUrl(rawLink, baseUrl) {
  if (!rawLink) return null;
  let link = rawLink.trim().replace(/&amp;/g, '&');
  if (link.startsWith('//')) link = 'https:' + link;
  try {
    const parsed = new URL(link, baseUrl);
    if (!['http:', 'https:'].includes(parsed.protocol)) return null;
    // Strip common UTM tracking params
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid'].forEach(p => {
      parsed.searchParams.delete(p);
    });
    return parsed.href;
  } catch {
    return null;
  }
}

/**
 * Discovers same-origin Contact / About page URLs directly from homepage HTML
 */
function discoverContactLinks(html, baseUrl) {
  const found = [];
  const seen = new Set();
  if (!html || !baseUrl) return found;

  let baseParsed;
  try {
    baseParsed = new URL(baseUrl);
  } catch {
    return found;
  }
  const baseOrigin = baseParsed.origin;
  const baseNormalized = baseParsed.origin + baseParsed.pathname.replace(/\/+$/, '');

  const anchorRegex = /<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match;
  while ((match = anchorRegex.exec(html)) !== null) {
    const rawHref = match[1].trim();
    if (!rawHref || /^(mailto:|tel:|javascript:|data:)/i.test(rawHref)) continue;

    let resolved;
    try {
      resolved = new URL(rawHref, baseUrl);
    } catch {
      continue;
    }

    if (resolved.origin !== baseOrigin) continue;
    const pathLower = resolved.pathname.toLowerCase();
    // Skip non-HTML asset links
    if (/\.(pdf|png|jpg|jpeg|gif|svg|webp|zip|css|js|mp4|xml)$/i.test(pathLower)) continue;

    const cleanUrl = resolved.origin + resolved.pathname.replace(/\/+$/, '');
    if (cleanUrl === baseNormalized || seen.has(cleanUrl)) continue;

    const anchorText = match[2].replace(/<[^>]+>/g, ' ').trim().toLowerCase();
    const isMatch = CONTACT_LINK_KEYWORDS.some(kw => pathLower.includes(kw) || anchorText.includes(kw));
    if (isMatch) {
      seen.add(cleanUrl);
      // Prioritize contact pages over about pages
      const priority = (pathLower.includes('contact') || anchorText.includes('contact') || pathLower.includes('kontakt') || pathLower.includes('contacto')) ? 0 : 1;
      found.push({ url: resolved.href, priority });
    }
  }

  found.sort((a, b) => a.priority - b.priority);
  return found.map(item => item.url);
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

  // 1. Decode Cloudflare protected emails (data-cfemail="..." and /cdn-cgi/l/email-protection#...)
  const cfAttrRegex = /data-cfemail=["']([0-9a-fA-F]{4,})["']/gi;
  let match;
  while ((match = cfAttrRegex.exec(html)) !== null) {
    const decoded = decodeCloudflareEmail(match[1]);
    const cleaned = cleanEmail(decoded);
    if (cleaned) emails.add(cleaned);
  }

  const cfPathRegex = /\/cdn-cgi\/l\/email-protection#([0-9a-fA-F]{4,})/gi;
  while ((match = cfPathRegex.exec(html)) !== null) {
    const decoded = decodeCloudflareEmail(match[1]);
    const cleaned = cleanEmail(decoded);
    if (cleaned) emails.add(cleaned);
  }

  // 2. Find mailto: links (including multi-recipient, URL-encoded, or with query strings)
  const mailtoRegex = /mailto:([^"'>\s?]+)/gi;
  while ((match = mailtoRegex.exec(html)) !== null) {
    const candidates = match[1].split(/[,;]+/);
    for (const candidate of candidates) {
      const cleaned = cleanEmail(candidate);
      if (cleaned) emails.add(cleaned);
    }
  }

  // 3. Find HTML-entity obfuscated emails (e.g. info&#64;domain.com)
  const entityEmailRegex = /[a-zA-Z0-9._%+-]+(?:&#64;|&#x40;)[a-zA-Z0-9.-]+\.[a-zA-Z]{2,12}/gi;
  while ((match = entityEmailRegex.exec(html)) !== null) {
    const cleaned = cleanEmail(match[0]);
    if (cleaned) emails.add(cleaned);
  }

  // 4. Generic regex email search
  const textEmailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,12}/g;
  while ((match = textEmailRegex.exec(html)) !== null) {
    const cleaned = cleanEmail(match[0]);
    if (cleaned) emails.add(cleaned);
  }

  // 5. Social media links extraction
  if (includeSocial) {
    const hrefRegex = /href=["']((?:https?:)?\/\/[^"'>\s]+)["']/gi;
    while ((match = hrefRegex.exec(html)) !== null) {
      const normalizedLink = normalizeSocialUrl(match[1], baseUrl);
      if (!normalizedLink) continue;

      try {
        const parsed = new URL(normalizedLink);
        const host = parsed.hostname.toLowerCase();
        const path = parsed.pathname.toLowerCase();
        const cleanPath = path.replace(/\/+$/, '');

        if (cleanPath.length < 2) continue;

        // Instagram
        if (!socials.instagram && (host === 'instagram.com' || host.endsWith('.instagram.com') || host === 'instagr.am')) {
          const blocked = ['/p/', '/reel/', '/reels/', '/explore', '/stories', '/accounts', '/tv/', '/share'];
          if (!blocked.some(b => path.startsWith(b) || path.includes(b))) {
            socials.instagram = normalizedLink;
          }
        }
        // Facebook
        if (!socials.facebook && (host === 'facebook.com' || host.endsWith('.facebook.com') || host === 'fb.com' || host.endsWith('.fb.com'))) {
          const blocked = ['/sharer', '/share', '/login', '/tr', '/plugins', '/dialog', '/help', '/policies', '/privacy', '/terms', '/hashtag', '/watch'];
          if (!blocked.some(b => path.startsWith(b) || path.includes(b))) {
            socials.facebook = normalizedLink;
          }
        }
        // LinkedIn
        if (!socials.linkedin && (host === 'linkedin.com' || host.endsWith('.linkedin.com'))) {
          if ((path.includes('/company/') || path.includes('/in/')) && cleanPath.length > 4 && !path.includes('/share')) {
            socials.linkedin = normalizedLink;
          }
        }
        // Twitter / X
        if (!socials.twitter && (host === 'twitter.com' || host.endsWith('.twitter.com') || host === 'x.com' || host.endsWith('.x.com'))) {
          const blocked = ['/intent', '/share', '/home', '/search', '/hashtag', '/i/', '/status/', '/login', '/explore'];
          if (!blocked.some(b => path.startsWith(b) || path.includes(b))) {
            socials.twitter = normalizedLink;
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
 * Merges newly discovered social links into target object without overwriting existing ones
 */
function mergeSocials(target, incoming) {
  if (!incoming) return;
  if (!target.instagram && incoming.instagram) target.instagram = incoming.instagram;
  if (!target.facebook && incoming.facebook) target.facebook = incoming.facebook;
  if (!target.linkedin && incoming.linkedin) target.linkedin = incoming.linkedin;
  if (!target.twitter && incoming.twitter) target.twitter = incoming.twitter;
}

/**
 * Searches a business website and discovered/fallback contact & about subpages
 */
async function scrapeBusinessWebsite(rawUrl, options = { deepSearch: true, includeSocial: true }) {
  const normalized = normalizeUrl(rawUrl);
  if (!normalized) {
    return {
      success: false,
      reachable: false,
      error: 'Invalid URL',
      emails: [],
      socials: { instagram: '', facebook: '', linkedin: '', twitter: '' }
    };
  }

  const allEmails = new Set();
  const socials = { instagram: '', facebook: '', linkedin: '', twitter: '' };
  let reachable = false;
  let effectiveUrl = normalized;
  let discoveredSubpages = [];

  // 1. Fetch Homepage
  const homeRes = await fetchWithTimeout(normalized, FETCH_TIMEOUT_MS);
  if (homeRes.ok && homeRes.html) {
    reachable = true;
    effectiveUrl = homeRes.finalUrl || normalized;
    const homeExtracted = extractFromHtml(homeRes.html, effectiveUrl, options.includeSocial);
    homeExtracted.emails.forEach(e => allEmails.add(e));
    mergeSocials(socials, homeExtracted.socials);
    if (options.deepSearch) {
      discoveredSubpages = discoverContactLinks(homeRes.html, effectiveUrl);
    }
  }

  // 2. Deep Search: inspect discovered contact/about links first, then standard fallback paths
  if (options.deepSearch && allEmails.size < 2) {
    try {
      const parsedBase = new URL(effectiveUrl);
      const origin = parsedBase.origin;
      const fallbackUrls = ['/contact', '/contact-us', '/about', '/about-us'].map(p => `${origin}${p}`);

      // Combine discovered links + fallbacks, deduplicated by normalized path
      const candidateUrls = [];
      const seenPaths = new Set([parsedBase.origin + parsedBase.pathname.replace(/\/+$/, '')]);

      for (const candidate of [...discoveredSubpages, ...fallbackUrls]) {
        try {
          const parsed = new URL(candidate);
          const key = parsed.origin + parsed.pathname.replace(/\/+$/, '');
          if (!seenPaths.has(key)) {
            seenPaths.add(key);
            candidateUrls.push(parsed.href);
          }
        } catch {
          // Skip invalid candidate
        }
        if (candidateUrls.length >= MAX_SUBPAGES) break;
      }

      for (const subUrl of candidateUrls) {
        if (allEmails.size >= 2) break;
        const subRes = await fetchWithTimeout(subUrl, SUBPAGE_TIMEOUT_MS);
        if (subRes.ok && subRes.html) {
          reachable = true;
          const subExtracted = extractFromHtml(subRes.html, subRes.finalUrl || subUrl, options.includeSocial);
          subExtracted.emails.forEach(e => allEmails.add(e));
          mergeSocials(socials, subExtracted.socials);
        }
      }
    } catch (err) {
      console.warn('[MapsLeads] Deep search error:', err);
    }
  }

  let siteHostname = '';
  try {
    siteHostname = new URL(effectiveUrl).hostname;
  } catch {
    siteHostname = '';
  }

  const rankedEmails = rankEmails(Array.from(allEmails), siteHostname);

  return {
    success: true,
    reachable,
    emails: rankedEmails,
    socials
  };
}

/**
 * Service Worker Event Listeners
 */

if (typeof chrome !== 'undefined' && chrome.runtime) {
  chrome.runtime.onInstalled.addListener(async () => {
    const state = await getAppState();
    await updateExtensionBadge(state.dailyUsage.count, state);
    console.log('[MapsLeads] Extension installed and initialized successfully.');
  });

  chrome.runtime.onStartup.addListener(async () => {
    const state = await getAppState();
    await updateExtensionBadge(state.dailyUsage.count, state);
  });

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    (async () => {
      try {
        const state = await getAppState();
        const { userPlan, planSource, trialStatus, licenseInfo, dailyUsage, settings, today } = state;

        switch (message.type) {
          case 'GET_STATUS': {
            sendResponse({
              success: true,
              userPlan,
              planSource,
              trialStatus,
              checkoutEnabled: MONETIZATION_CONFIG.checkoutEnabled,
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
              const updatedState = await getAppState();
              await updateExtensionBadge(updatedState.dailyUsage.count, updatedState);
              await broadcastStateUpdate(updatedState);
              sendResponse({
                success: true,
                userPlan: updatedState.userPlan,
                planSource: updatedState.planSource,
                trialStatus: updatedState.trialStatus,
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
            const updatedState = await getAppState();
            await updateExtensionBadge(updatedState.dailyUsage.count, updatedState);
            await broadcastStateUpdate(updatedState);
            sendResponse({
              success: true,
              userPlan: updatedState.userPlan,
              planSource: updatedState.planSource,
              trialStatus: updatedState.trialStatus,
              licenseInfo: null
            });
            break;
          }

          case 'OPEN_CHECKOUT': {
            if (MONETIZATION_CONFIG.checkoutEnabled && MONETIZATION_CONFIG.checkoutUrl) {
              await chrome.tabs.create({ url: MONETIZATION_CONFIG.checkoutUrl });
              sendResponse({ success: true, checkoutOpened: true });
            } else {
              sendResponse({
                success: false,
                checkoutOpened: false,
                message: 'Self-serve checkout is coming soon. Enjoy the 30-day Pro trial or activate a license key.'
              });
            }
            break;
          }

          case 'SAVE_SETTINGS': {
            const newSettings = {
              ...DEFAULT_SETTINGS,
              ...settings,
              ...(message.settings || {})
            };
            await chrome.storage.local.set({ settings: newSettings });
            await broadcastStateUpdate({ ...state, settings: newSettings });
            sendResponse({ success: true, settings: newSettings });
            break;
          }

          case 'ENRICH_SINGLE_LEAD': {
            if (userPlan === 'free' && dailyUsage.count >= FREE_DAILY_LIMIT) {
              sendResponse({
                success: false,
                limitReached: true,
                message: `Free daily limit (${FREE_DAILY_LIMIT} leads) reached. Resets at midnight.`
              });
              break;
            }

            const url = message.url;
            const scrapeResult = await scrapeBusinessWebsite(url, {
              deepSearch: settings.deepSearch,
              includeSocial: settings.includeSocial
            });

            // Only charge quota when the website was actually reachable
            let count = dailyUsage.count;
            if (scrapeResult.reachable) {
              count = await incrementUsage();
            }

            sendResponse({
              success: true,
              data: scrapeResult,
              dailyUsage: { date: today, count },
              userPlan,
              planSource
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
                if (scrapeResult.reachable) {
                  currentCount = await incrementUsage();
                }
                results.push({
                  ...lead,
                  email: scrapeResult.emails[0] || '',
                  allEmails: scrapeResult.emails.join(', '),
                  instagram: scrapeResult.socials.instagram || '',
                  facebook: scrapeResult.socials.facebook || '',
                  linkedin: scrapeResult.socials.linkedin || '',
                  twitter: scrapeResult.socials.twitter || '',
                  enriched: true,
                  reachable: scrapeResult.reachable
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
}

// CommonJS export hook for local unit testing (ignored in browser service worker)
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    computeTrialStatus,
    isPrivateOrLocalHost,
    normalizeUrl,
    getRootDomain,
    decodeCloudflareEmail,
    cleanEmail,
    rankEmails,
    normalizeSocialUrl,
    discoverContactLinks,
    extractFromHtml,
    mergeSocials
  };
}
