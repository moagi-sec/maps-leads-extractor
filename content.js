/**
 * content.js - MapsLeads Floating HUD & Extraction Engine
 *
 * Injects a non-intrusive floating SaaS dock directly onto Google Maps
 * to automate scrolling, extract business details, preview & filter leads,
 * run concurrent background email enrichment, and export to CSV / JSON / clipboard.
 */

(function () {
  'use strict';

  // Allow pure-function unit testing in Node without a browser DOM
  const isBrowser = typeof window !== 'undefined' && typeof document !== 'undefined';

  if (isBrowser) {
    if (window.__mapsLeadsLoaded) return;
    window.__mapsLeadsLoaded = true;
  }

  const MAX_PERSISTED_LEADS = 2000;
  const ENRICH_CONCURRENCY = 3;

  // State Management
  const state = {
    leads: new Map(), // key: canonical id, value: lead object
    isAutoScrolling: false,
    isEnriching: false,
    cancelEnrichment: false,
    sessionEpoch: 0,
    scrollTimer: null,
    toastTimer: null,
    persistTimer: null,
    observerTimer: null,
    feedObserver: null,
    observedFeedEl: null,
    noProgressCount: 0,
    lastScrollHeight: 0,
    userPlan: 'free',
    planSource: 'trial',
    trialStatus: { active: false, expired: false, daysRemaining: 0 },
    checkoutEnabled: false,
    dailyUsage: { date: '', count: 0 },
    freeLimit: 25,
    settings: {
      includeSocial: true,
      filterNoWebsite: false,
      deepSearch: true,
      minRating: 0
    },
    uiFilter: {
      search: '',
      hasEmailOnly: false
    },
    isDrawerOpen: false
  };

  /**
   * SVGs for UI icons (static trusted markup)
   */
  const ICONS = {
    logo: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>`,
    play: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>`,
    stop: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 6h12v12H6z"/></svg>`,
    searchMail: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path><polyline points="22,6 12,13 2,6"></polyline></svg>`,
    download: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>`,
    minus: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
    list: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/></svg>`,
    trash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>`,
    copy: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`,
    code: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>`
  };

  /* -------------------------------------------------------------------------- */
  /* Pure Helper Functions (also exported for Node unit tests)                   */
  /* -------------------------------------------------------------------------- */

  /**
   * Checks whether a URL belongs to Google infrastructure (all regional TLDs)
   */
  function isGoogleDomain(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return true;
    try {
      const host = new URL(rawUrl).hostname.toLowerCase();
      if (/(^|\.)google\.[a-z.]{2,}$/i.test(host)) return true;
      if (/(^|\.)(goo\.gl|g\.page|gstatic\.com|googleusercontent\.com|googleapis\.com)$/i.test(host)) {
        return true;
      }
      return false;
    } catch {
      return true;
    }
  }

  /**
   * Unwraps Google redirect links (e.g. https://www.google.com/url?q=https://example.com)
   */
  function unwrapWebsiteUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return '';
    try {
      const parsed = new URL(rawUrl);
      if (/(^|\.)google\.[a-z.]{2,}$/i.test(parsed.hostname) && parsed.pathname === '/url') {
        const target = parsed.searchParams.get('q') || parsed.searchParams.get('url');
        if (target && !isGoogleDomain(target)) {
          return target;
        }
      }
    } catch {
      return '';
    }
    return isGoogleDomain(rawUrl) ? '' : rawUrl;
  }

  /**
   * Canonicalizes a Google Maps place URL for deduplication
   */
  function canonicalizeMapsUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return '';
    try {
      const parsed = new URL(rawUrl);
      // Strip volatile authuser / hl / entry / g_ep query params
      return `${parsed.origin}${parsed.pathname}`;
    } catch {
      return rawUrl;
    }
  }

  /**
   * Detects whether a text token is a rating/review block (e.g. "4.8(120)" or "No reviews")
   */
  function isRatingText(text) {
    if (!text) return false;
    const t = text.trim();
    return /^\d([.,]\d)?\s*\([\d,.\skKmM]+\)/.test(t) || /^no reviews$/i.test(t);
  }

  /**
   * Detects price tier markers (e.g. "$", "$$", "€€€", "££", "R100–200", "$10–20")
   */
  function isPriceText(text) {
    if (!text) return false;
    const t = text.trim();
    return /^[$€£¥₹R]{1,4}(\s*[\d,.\s–-]+)?$/i.test(t) || /^[$€£¥₹]\d+/.test(t);
  }

  /**
   * Detects business hours or status text (e.g. "Open · Closes 5 PM", "Closed", "Open 24 hours")
   */
  function isHoursOrStatusText(text) {
    if (!text) return false;
    const t = text.trim();
    return /^(open|closed|opens|closes|temporarily closed|permanently closed|24 hours)\b/i.test(t)
      || /\b(am|pm)\b/i.test(t)
      || /\bopen 24 hours\b/i.test(t);
  }

  /**
   * Extracts a clean phone number from text while avoiding ratings, hours, and postal codes
   */
  function extractPhoneFromText(text) {
    if (!text || isRatingText(text)) return '';
    const cleanedText = text.replace(/\b\d{1,2}(:\d{2})?\s*(am|pm)\b/gi, '');
    const phoneRegex = /(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,5}\)[\s.-]?|\d{2,5}[\s.-])\d{3,4}[\s.-]?\d{3,4}(?:[\s.-]?\d{1,4})?/;
    const match = cleanedText.match(phoneRegex);
    if (!match) return '';
    const candidate = match[0].trim();
    const digitsOnly = candidate.replace(/\D/g, '');
    if (digitsOnly.length < 7 || digitsOnly.length > 15) return '';
    return candidate;
  }

  /**
   * Parses leaf text rows from a Google Maps card into { category, address, phone }
   */
  function parseCardTextRows(leafRows, explicitPhone = '') {
    let category = '';
    let address = '';
    let phone = explicitPhone || '';

    for (const row of leafRows) {
      const trimmed = (row || '').trim();
      if (!trimmed) continue;
      // Skip review snippets wrapped in quotes
      if (/^["“].*["”]$/.test(trimmed)) continue;
      // Skip pure rating rows
      if (isRatingText(trimmed)) continue;

      const segments = trimmed.split(/[·•]/).map(s => s.trim()).filter(Boolean);

      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        if (!seg || isRatingText(seg) || isPriceText(seg)) continue;

        // Check for phone number
        if (!phone) {
          const foundPhone = extractPhoneFromText(seg);
          if (foundPhone) {
            phone = foundPhone;
            // If segment was mostly the phone number, don't reuse it as address/category
            const remainder = seg.replace(foundPhone, '').trim();
            if (remainder.length < 4) continue;
          }
        }

        if (isHoursOrStatusText(seg)) continue;

        // First clean descriptive segment is almost always the business category
        if (!category && !/^\d/.test(seg) && seg.length <= 50) {
          category = seg;
          continue;
        }

        // Next non-hours, non-phone segment with digits or street structure is the address
        if (!address && seg !== category && seg.length >= 4) {
          const stripped = phone ? seg.replace(phone, '').trim() : seg;
          if (stripped.length >= 4 && (/\d/.test(stripped) || /,/.test(stripped) || /\b(st|street|ave|avenue|rd|road|blvd|dr|drive|ln|lane|way|plaza|suite|ste|hwy|parkway|pkwy)\b/i.test(stripped))) {
            address = stripped;
          }
        }
      }
    }

    return { category, address, phone };
  }

  /**
   * Sanitizes a CSV cell value to prevent spreadsheet formula injection while preserving phone numbers
   */
  function sanitizeCsvCell(val) {
    let str = String(val == null ? '' : val);
    // Neutralize leading =, @, tab, CR, or +/- followed by formula-like expressions (e.g. +cmd|, +SUM()
    // while keeping international phone numbers like "+1 512-555-0199" untouched
    if (/^[=@\t\r]/.test(str) || /^[+-](?=[a-zA-Z(=@|])/.test(str)) {
      str = `'${str}`;
    }
    return `"${str.replace(/"/g, '""')}"`;
  }

  /**
   * Builds RFC 4180 CSV content with UTF-8 BOM
   */
  function buildCsvContent(leads) {
    const headers = [
      'Business Name',
      'Category',
      'Star Rating',
      'Review Count',
      'Phone Number',
      'Website',
      'Primary Email',
      'All Emails',
      'Instagram',
      'Facebook',
      'LinkedIn',
      'Twitter / X',
      'Full Address',
      'Google Maps URL'
    ];

    const rows = [headers];
    for (const lead of leads) {
      rows.push([
        lead.name || '',
        lead.category || '',
        lead.rating || '',
        lead.reviews || '',
        lead.phone || '',
        lead.website || '',
        lead.email || '',
        lead.allEmails || '',
        lead.instagram || '',
        lead.facebook || '',
        lead.linkedin || '',
        lead.twitter || '',
        lead.address || '',
        lead.mapsUrl || ''
      ]);
    }

    return '\uFEFF' + rows.map(row => row.map(sanitizeCsvCell).join(',')).join('\r\n');
  }

  /* -------------------------------------------------------------------------- */
  /* Browser HUD & Controller                                                    */
  /* -------------------------------------------------------------------------- */

  if (!isBrowser) {
    if (typeof module !== 'undefined' && module.exports) {
      module.exports = {
        isGoogleDomain,
        unwrapWebsiteUrl,
        canonicalizeMapsUrl,
        isRatingText,
        isPriceText,
        isHoursOrStatusText,
        extractPhoneFromText,
        parseCardTextRows,
        sanitizeCsvCell,
        buildCsvContent
      };
    }
    return;
  }

  /**
   * Returns leads matching active settings (filterNoWebsite, minRating) and HUD filters
   */
  function getFilteredLeads() {
    const minRating = Number(state.settings.minRating) || 0;
    const filterNoWebsite = !!state.settings.filterNoWebsite;
    const hasEmailOnly = !!state.uiFilter.hasEmailOnly;
    const search = (state.uiFilter.search || '').trim().toLowerCase();

    const filtered = [];
    for (const lead of state.leads.values()) {
      if (filterNoWebsite && !lead.website) continue;
      if (minRating > 0) {
        const parsedRating = parseFloat(String(lead.rating || '').replace(',', '.'));
        if (Number.isNaN(parsedRating) || parsedRating < minRating) continue;
      }
      if (hasEmailOnly && !lead.email) continue;
      if (search) {
        const haystack = `${lead.name} ${lead.category} ${lead.address} ${lead.email} ${lead.phone}`.toLowerCase();
        if (!haystack.includes(search)) continue;
      }
      filtered.push(lead);
    }
    return filtered;
  }

  /**
   * Extracts a filesystem-safe slug from the current Google Maps search query
   */
  function getSearchQuerySlug() {
    let query = '';
    const searchInput = document.querySelector('#searchboxinput, input[name="q"]');
    if (searchInput && searchInput.value) {
      query = searchInput.value.trim();
    } else {
      const pathMatch = window.location.pathname.match(/\/maps\/search\/([^/]+)/);
      if (pathMatch && pathMatch[1]) {
        try {
          query = decodeURIComponent(pathMatch[1]).replace(/\+/g, ' ');
        } catch {
          query = pathMatch[1];
        }
      }
    }
    const slug = query
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);
    return slug ? `-${slug}` : '';
  }

  /**
   * Persists current session leads to chrome.storage.local (debounced)
   */
  function schedulePersistLeads() {
    if (state.persistTimer) clearTimeout(state.persistTimer);
    state.persistTimer = setTimeout(async () => {
      try {
        const list = Array.from(state.leads.values()).slice(0, MAX_PERSISTED_LEADS);
        await chrome.storage.local.set({ sessionLeads: list });
      } catch (err) {
        console.warn('[MapsLeads] Could not persist session leads:', err);
      }
    }, 600);
  }

  /**
   * Restores previously saved session leads on page load
   */
  async function restorePersistedLeads() {
    try {
      const { sessionLeads } = await chrome.storage.local.get('sessionLeads');
      if (Array.isArray(sessionLeads) && sessionLeads.length > 0) {
        for (const lead of sessionLeads) {
          if (lead && lead.id && !state.leads.has(lead.id)) {
            state.leads.set(lead.id, lead);
          }
        }
        updateCountersUI();
        if (state.isDrawerOpen) renderLeadPreviewList();
      }
    } catch (err) {
      console.warn('[MapsLeads] Could not restore session leads:', err);
    }
  }

  /**
   * Builds the Floating Dock DOM
   */
  function createHUD() {
    if (document.getElementById('mapsleads-dock')) return;

    const dock = document.createElement('div');
    dock.id = 'mapsleads-dock';
    dock.innerHTML = `
      <!-- Floating Toast (placed outside .mapsleads-panel so overflow:hidden never clips it) -->
      <div class="mapsleads-toast" id="mapsleads-toast" role="status" aria-live="polite"></div>

      <!-- Minimized pill trigger -->
      <div class="mapsleads-mini-trigger" id="mapsleads-trigger-expand" title="Open MapsLeads Extractor">
        <span class="mapsleads-logo-icon">${ICONS.logo}</span>
        <span>MapsLeads (<span id="mapsleads-mini-count">0</span>)</span>
      </div>

      <!-- Main Dock Panel -->
      <div class="mapsleads-panel">
        <!-- Header -->
        <div class="mapsleads-header">
          <div class="mapsleads-brand">
            <span class="mapsleads-logo-icon">${ICONS.logo}</span>
            <span>MapsLeads</span>
            <span class="mapsleads-badge" id="mapsleads-plan-badge" title="Click to upgrade or manage license">FREE</span>
          </div>
          <div class="mapsleads-header-actions">
            <button class="mapsleads-icon-btn" id="mapsleads-btn-toggle-list" type="button" title="Toggle Lead Preview & Filters">
              ${ICONS.list}
            </button>
            <button class="mapsleads-icon-btn" id="mapsleads-btn-clear" type="button" title="Clear Collected Leads">
              ${ICONS.trash}
            </button>
            <button class="mapsleads-icon-btn" id="mapsleads-btn-minimize" type="button" title="Minimize Dock">
              ${ICONS.minus}
            </button>
          </div>
        </div>

        <!-- Body -->
        <div class="mapsleads-body">
          <!-- Metrics -->
          <div class="mapsleads-metrics">
            <div class="mapsleads-metric-card">
              <span class="mapsleads-metric-title">Leads</span>
              <span class="mapsleads-metric-value" id="mapsleads-stat-total">0</span>
            </div>
            <div class="mapsleads-metric-card">
              <span class="mapsleads-metric-title">Websites</span>
              <span class="mapsleads-metric-value" id="mapsleads-stat-websites">0</span>
            </div>
            <div class="mapsleads-metric-card">
              <span class="mapsleads-metric-title">Emails</span>
              <span class="mapsleads-metric-value accent" id="mapsleads-stat-emails">0</span>
            </div>
          </div>

          <!-- Collapsible Lead Preview & Filters Drawer -->
          <div class="mapsleads-drawer" id="mapsleads-drawer">
            <div class="mapsleads-filter-bar">
              <input
                type="text"
                id="mapsleads-filter-search"
                class="mapsleads-filter-input"
                placeholder="Search leads..."
                autocomplete="off"
              >
              <select id="mapsleads-filter-rating" class="mapsleads-filter-select" title="Minimum Star Rating">
                <option value="0">Any ★</option>
                <option value="3.5">3.5+ ★</option>
                <option value="4">4.0+ ★</option>
                <option value="4.5">4.5+ ★</option>
              </select>
              <button type="button" id="mapsleads-filter-email" class="mapsleads-filter-pill" title="Show only leads with an email">
                Email
              </button>
            </div>
            <div class="mapsleads-lead-list" id="mapsleads-lead-list"></div>
          </div>

          <!-- Progress bar -->
          <div class="mapsleads-progress-wrap" id="mapsleads-progress-wrap">
            <div class="mapsleads-progress-info">
              <span id="mapsleads-progress-label">Enriching leads...</span>
              <span id="mapsleads-progress-percent">0%</span>
            </div>
            <div class="mapsleads-progress-bar-bg">
              <div class="mapsleads-progress-bar-fill" id="mapsleads-progress-fill"></div>
            </div>
          </div>

          <!-- Upgrade / License Modal Banner -->
          <div class="mapsleads-upgrade-modal" id="mapsleads-upgrade-modal">
            <div class="mapsleads-upgrade-header">
              <span class="mapsleads-upgrade-title" id="mapsleads-upgrade-title">Daily Free Quota Reached (25/25)</span>
              <button class="mapsleads-upgrade-close" id="mapsleads-upgrade-close" type="button" title="Close">&times;</button>
            </div>
            <p class="mapsleads-upgrade-desc" id="mapsleads-upgrade-desc">
              Daily quota resets at midnight, or enter a Pro license key below for unlimited extractions.
            </p>
            <div class="mapsleads-upgrade-actions">
              <button class="mapsleads-btn mapsleads-btn-primary" id="mapsleads-modal-checkout" type="button" style="display: none;">
                Get Pro License — $19/mo
              </button>
              <div class="mapsleads-modal-key-row">
                <input
                  type="text"
                  id="mapsleads-modal-key-input"
                  class="mapsleads-modal-input"
                  placeholder="Paste license key (e.g. PRO-...)"
                  autocomplete="off"
                  spellcheck="false"
                >
                <button class="mapsleads-modal-activate-btn" id="mapsleads-modal-btn-activate" type="button">
                  Activate
                </button>
              </div>
              <div class="mapsleads-modal-feedback" id="mapsleads-modal-feedback"></div>
            </div>
          </div>

          <!-- Action Buttons -->
          <div class="mapsleads-actions">
            <button class="mapsleads-btn mapsleads-btn-primary" id="mapsleads-btn-scroll" type="button">
              <span id="mapsleads-scroll-icon">${ICONS.play}</span>
              <span id="mapsleads-scroll-text">Auto-Scroll & Collect</span>
            </button>

            <button class="mapsleads-btn mapsleads-btn-secondary" id="mapsleads-btn-enrich" type="button">
              <span id="mapsleads-enrich-icon">${ICONS.searchMail}</span>
              <span id="mapsleads-enrich-text">Extract Emails</span>
            </button>

            <button class="mapsleads-btn mapsleads-btn-export" id="mapsleads-btn-export" type="button">
              ${ICONS.download}
              <span>Export CSV (<span id="mapsleads-export-count">0</span>)</span>
            </button>

            <button class="mapsleads-btn mapsleads-btn-util" id="mapsleads-btn-copy-emails" type="button" title="Copy all extracted emails to clipboard">
              ${ICONS.copy}
              <span>Copy Emails (<span id="mapsleads-copy-email-count">0</span>)</span>
            </button>

            <button class="mapsleads-btn mapsleads-btn-util" id="mapsleads-btn-export-json" type="button" title="Download leads as JSON">
              ${ICONS.code}
              <span>Export JSON</span>
            </button>
          </div>
        </div>

        <!-- Footer -->
        <div class="mapsleads-footer">
          <div class="mapsleads-status">
            <span class="mapsleads-status-dot" id="mapsleads-status-dot"></span>
            <span id="mapsleads-status-text">Ready to extract</span>
          </div>
          <span id="mapsleads-quota-text">Daily: 0/25</span>
        </div>
      </div>
    `;

    document.body.appendChild(dock);
    attachHUDListeners();
    fetchInitialStatus();
    restorePersistedLeads();
    ensureFeedObserver();
    collectVisibleCards();
  }

  /**
   * Shows or hides the inline Pro Upgrade / License modal inside the floating dock
   */
  function showUpgradeModal(titleText = `Daily Free Quota Reached (${state.freeLimit}/${state.freeLimit})`) {
    const modal = document.getElementById('mapsleads-upgrade-modal');
    const title = document.getElementById('mapsleads-upgrade-title');
    const desc = document.getElementById('mapsleads-upgrade-desc');
    const feedback = document.getElementById('mapsleads-modal-feedback');
    const checkoutBtn = document.getElementById('mapsleads-modal-checkout');
    if (!modal) return;
    if (title) title.textContent = titleText;
    if (checkoutBtn) {
      checkoutBtn.style.display = state.checkoutEnabled ? 'inline-flex' : 'none';
      checkoutBtn.textContent = 'Get Pro License — $19/mo';
    }
    if (desc) {
      desc.textContent = state.checkoutEnabled
        ? 'Unlock unlimited daily email & social extractions with MapsLeads Pro.'
        : 'Daily free quota resets at midnight, or paste a Pro license key below for unlimited extractions.';
    }
    if (feedback) {
      feedback.textContent = '';
      feedback.className = 'mapsleads-modal-feedback';
    }
    modal.classList.add('visible');
  }

  function hideUpgradeModal() {
    const modal = document.getElementById('mapsleads-upgrade-modal');
    if (modal) modal.classList.remove('visible');
  }

  /**
   * Renders the collapsible Lead Preview list safely using DOM nodes (XSS-safe)
   */
  function renderLeadPreviewList() {
    const listEl = document.getElementById('mapsleads-lead-list');
    if (!listEl) return;

    const filtered = getFilteredLeads();
    listEl.textContent = '';

    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'mapsleads-lead-empty';
      empty.textContent = state.leads.size === 0
        ? 'No leads yet. Scroll Maps or click Auto-Scroll.'
        : 'No leads match current filters.';
      listEl.appendChild(empty);
      return;
    }

    const fragment = document.createDocumentFragment();
    const visible = filtered.slice(0, 150);

    for (const lead of visible) {
      const row = document.createElement('div');
      row.className = 'mapsleads-lead-row';

      const main = document.createElement('div');
      main.className = 'mapsleads-lead-main';

      const nameLine = document.createElement('div');
      nameLine.className = 'mapsleads-lead-name';
      nameLine.textContent = lead.name;
      nameLine.title = lead.name;

      const metaLine = document.createElement('div');
      metaLine.className = 'mapsleads-lead-meta';
      const metaParts = [];
      if (lead.rating) metaParts.push(`★ ${lead.rating}`);
      if (lead.category) metaParts.push(lead.category);
      if (lead.email) metaParts.push(lead.email);
      else if (lead.phone) metaParts.push(lead.phone);
      metaLine.textContent = metaParts.join(' · ') || 'No details';
      metaLine.title = metaLine.textContent;

      main.appendChild(nameLine);
      main.appendChild(metaLine);

      const badges = document.createElement('div');
      badges.className = 'mapsleads-lead-tags';

      if (lead.email) {
        const tag = document.createElement('span');
        tag.className = 'mapsleads-tag email';
        tag.textContent = 'Email';
        badges.appendChild(tag);
      } else if (lead.website) {
        const tag = document.createElement('span');
        tag.className = 'mapsleads-tag web';
        tag.textContent = 'Web';
        badges.appendChild(tag);
      }

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'mapsleads-lead-remove';
      removeBtn.title = 'Remove lead';
      removeBtn.textContent = '×';
      removeBtn.addEventListener('click', () => {
        state.leads.delete(lead.id);
        schedulePersistLeads();
        updateCountersUI();
        renderLeadPreviewList();
      });

      badges.appendChild(removeBtn);
      row.appendChild(main);
      row.appendChild(badges);
      fragment.appendChild(row);
    }

    if (filtered.length > visible.length) {
      const more = document.createElement('div');
      more.className = 'mapsleads-lead-empty';
      more.textContent = `+ ${filtered.length - visible.length} more leads (all included in export)`;
      fragment.appendChild(more);
    }

    listEl.appendChild(fragment);
  }

  /**
   * Attaches event listeners to HUD elements
   */
  function attachHUDListeners() {
    const dock = document.getElementById('mapsleads-dock');
    const btnScroll = document.getElementById('mapsleads-btn-scroll');
    const btnEnrich = document.getElementById('mapsleads-btn-enrich');
    const btnExport = document.getElementById('mapsleads-btn-export');
    const btnCopyEmails = document.getElementById('mapsleads-btn-copy-emails');
    const btnExportJson = document.getElementById('mapsleads-btn-export-json');
    const btnToggleList = document.getElementById('mapsleads-btn-toggle-list');
    const btnClear = document.getElementById('mapsleads-btn-clear');
    const btnMinimize = document.getElementById('mapsleads-btn-minimize');
    const triggerExpand = document.getElementById('mapsleads-trigger-expand');
    const planBadge = document.getElementById('mapsleads-plan-badge');
    const modalClose = document.getElementById('mapsleads-upgrade-close');
    const modalCheckout = document.getElementById('mapsleads-modal-checkout');
    const modalKeyInput = document.getElementById('mapsleads-modal-key-input');
    const modalBtnActivate = document.getElementById('mapsleads-modal-btn-activate');
    const modalFeedback = document.getElementById('mapsleads-modal-feedback');
    const drawer = document.getElementById('mapsleads-drawer');
    const filterSearch = document.getElementById('mapsleads-filter-search');
    const filterRating = document.getElementById('mapsleads-filter-rating');
    const filterEmailBtn = document.getElementById('mapsleads-filter-email');

    btnScroll.addEventListener('click', toggleAutoScroll);
    btnEnrich.addEventListener('click', handleEnrichButtonClick);
    btnExport.addEventListener('click', handleExportCSV);
    btnCopyEmails.addEventListener('click', handleCopyEmails);
    btnExportJson.addEventListener('click', handleExportJSON);

    btnToggleList.addEventListener('click', () => {
      state.isDrawerOpen = !state.isDrawerOpen;
      drawer.classList.toggle('open', state.isDrawerOpen);
      btnToggleList.classList.toggle('active', state.isDrawerOpen);
      if (state.isDrawerOpen) {
        collectVisibleCards();
        renderLeadPreviewList();
      }
    });

    btnClear.addEventListener('click', async () => {
      if (state.isAutoScrolling) stopAutoScroll();
      if (state.isEnriching) state.cancelEnrichment = true;
      state.sessionEpoch++;
      if (state.persistTimer) {
        clearTimeout(state.persistTimer);
        state.persistTimer = null;
      }
      const count = state.leads.size;
      state.leads.clear();
      try {
        await chrome.storage.local.remove('sessionLeads');
      } catch {
        // Ignore storage error
      }
      updateCountersUI();
      if (state.isDrawerOpen) renderLeadPreviewList();
      setStatus('Session cleared', 'idle');
      showToast(count > 0 ? `Cleared ${count} collected leads` : 'Session is already empty');
    });

    filterSearch.addEventListener('input', () => {
      state.uiFilter.search = filterSearch.value;
      updateCountersUI();
      renderLeadPreviewList();
    });

    filterRating.addEventListener('change', async () => {
      const val = parseFloat(filterRating.value) || 0;
      state.settings.minRating = val;
      updateCountersUI();
      renderLeadPreviewList();
      try {
        await chrome.runtime.sendMessage({
          type: 'SAVE_SETTINGS',
          settings: { minRating: val }
        });
      } catch {
        // Ignore sync error
      }
    });

    filterEmailBtn.addEventListener('click', () => {
      state.uiFilter.hasEmailOnly = !state.uiFilter.hasEmailOnly;
      filterEmailBtn.classList.toggle('active', state.uiFilter.hasEmailOnly);
      updateCountersUI();
      renderLeadPreviewList();
    });

    btnMinimize.addEventListener('click', () => {
      dock.classList.add('minimized');
    });

    triggerExpand.addEventListener('click', () => {
      dock.classList.remove('minimized');
    });

    if (planBadge) {
      planBadge.addEventListener('click', () => {
        if (state.userPlan !== 'pro') {
          showUpgradeModal('Upgrade to MapsLeads Pro');
        }
      });
    }

    if (modalClose) {
      modalClose.addEventListener('click', hideUpgradeModal);
    }

    if (modalCheckout) {
      modalCheckout.addEventListener('click', async () => {
        try {
          const res = await chrome.runtime.sendMessage({ type: 'OPEN_CHECKOUT' });
          if (res && !res.success && res.message) {
            showToast(res.message);
          }
        } catch {
          showToast('Could not open checkout. Please reload Google Maps.');
        }
      });
    }

    async function handleModalKeyActivation() {
      const rawKey = (modalKeyInput && modalKeyInput.value || '').trim();
      if (!rawKey) {
        if (modalFeedback) {
          modalFeedback.textContent = 'Enter a license key first.';
          modalFeedback.className = 'mapsleads-modal-feedback error';
        }
        return;
      }

      if (modalBtnActivate) {
        modalBtnActivate.disabled = true;
        modalBtnActivate.textContent = '...';
      }

      try {
        const res = await chrome.runtime.sendMessage({
          type: 'ACTIVATE_LICENSE',
          licenseKey: rawKey
        });

        if (res && res.success) {
          state.userPlan = 'pro';
          state.planSource = res.planSource || 'license';
          updatePlanBadge();
          if (modalKeyInput) modalKeyInput.value = '';
          hideUpgradeModal();
          showToast('Pro license activated! Unlimited extractions unlocked.');
          setStatus('Pro Unlimited active', 'active');
        } else if (modalFeedback) {
          modalFeedback.textContent = (res && res.error) || 'Invalid license key.';
          modalFeedback.className = 'mapsleads-modal-feedback error';
        }
      } catch {
        if (modalFeedback) {
          modalFeedback.textContent = 'Verification failed. Try again.';
          modalFeedback.className = 'mapsleads-modal-feedback error';
        }
      } finally {
        if (modalBtnActivate) {
          modalBtnActivate.disabled = false;
          modalBtnActivate.textContent = 'Activate';
        }
      }
    }

    if (modalBtnActivate) {
      modalBtnActivate.addEventListener('click', handleModalKeyActivation);
    }
    if (modalKeyInput) {
      modalKeyInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          handleModalKeyActivation();
        }
      });
    }
  }

  /**
   * Shows a toast notification above the dock (with overlapping timer cancellation)
   */
  function showToast(message, duration = 3000) {
    const toast = document.getElementById('mapsleads-toast');
    if (!toast) return;
    if (state.toastTimer) clearTimeout(state.toastTimer);
    toast.textContent = message;
    toast.classList.add('visible');
    state.toastTimer = setTimeout(() => {
      toast.classList.remove('visible');
      state.toastTimer = null;
    }, duration);
  }

  /**
   * Updates status indicator text & style
   */
  function setStatus(text, mode = 'idle') {
    const statusText = document.getElementById('mapsleads-status-text');
    const statusDot = document.getElementById('mapsleads-status-dot');
    if (!statusText || !statusDot) return;

    statusText.textContent = text;
    statusDot.className = 'mapsleads-status-dot';
    if (mode === 'active') statusDot.classList.add('active');
    if (mode === 'pulsing') statusDot.classList.add('pulsing');
  }

  /**
   * Syncs rating select dropdown and checkout visibility with current settings
   */
  function syncFilterControlsFromSettings() {
    const filterRating = document.getElementById('mapsleads-filter-rating');
    if (filterRating) {
      filterRating.value = String(state.settings.minRating || 0);
    }
    const checkoutBtn = document.getElementById('mapsleads-modal-checkout');
    if (checkoutBtn) {
      checkoutBtn.style.display = state.checkoutEnabled ? 'inline-flex' : 'none';
      checkoutBtn.textContent = 'Get Pro License — $19/mo';
    }
  }

  /**
   * Fetches initial settings, trial status, quota, and plan from background
   */
  async function fetchInitialStatus() {
    try {
      const response = await chrome.runtime.sendMessage({ type: 'GET_STATUS' });
      if (response && response.success) {
        state.userPlan = response.userPlan;
        state.planSource = response.planSource || (response.userPlan === 'pro' ? 'license' : 'free');
        state.trialStatus = response.trialStatus || state.trialStatus;
        state.checkoutEnabled = !!response.checkoutEnabled;
        state.dailyUsage = response.dailyUsage;
        state.freeLimit = response.freeLimit;
        state.settings = { ...state.settings, ...(response.settings || {}) };
        syncFilterControlsFromSettings();
        updatePlanBadge();
        updateCountersUI();
      }
    } catch (err) {
      console.warn('[MapsLeads] Could not fetch initial status:', err);
    }
  }

  /**
   * Updates UI badge and quota label
   */
  function updatePlanBadge() {
    const badge = document.getElementById('mapsleads-plan-badge');
    const quota = document.getElementById('mapsleads-quota-text');
    if (!badge || !quota) return;

    if (state.planSource === 'license') {
      badge.textContent = 'PRO';
      badge.className = 'mapsleads-badge pro';
      badge.title = 'MapsLeads Pro Unlimited active';
      quota.textContent = 'Pro: Unlimited';
      hideUpgradeModal();
    } else if (state.planSource === 'trial' && state.userPlan === 'pro') {
      const days = (state.trialStatus && state.trialStatus.daysRemaining) || 1;
      badge.textContent = 'TRIAL';
      badge.className = 'mapsleads-badge pro';
      badge.title = `30-day free Pro trial (${days}d remaining)`;
      quota.textContent = `Trial: ${days}d left`;
      hideUpgradeModal();
    } else {
      badge.textContent = 'FREE';
      badge.className = 'mapsleads-badge';
      badge.title = 'Click to enter a Pro license key';
      const used = (state.dailyUsage && state.dailyUsage.count) || 0;
      quota.textContent = `Daily: ${used}/${state.freeLimit}`;
    }
  }

  /**
   * Updates counters on the HUD UI (batched via requestAnimationFrame)
   */
  function updateCountersUI() {
    requestAnimationFrame(() => {
      const filtered = getFilteredLeads();
      const total = filtered.length;
      let websites = 0;
      let emails = 0;

      for (const lead of filtered) {
        if (lead.website) websites++;
        if (lead.email) emails++;
      }

      const elTotal = document.getElementById('mapsleads-stat-total');
      const elWebsites = document.getElementById('mapsleads-stat-websites');
      const elEmails = document.getElementById('mapsleads-stat-emails');
      const elExportCount = document.getElementById('mapsleads-export-count');
      const elCopyEmailCount = document.getElementById('mapsleads-copy-email-count');
      const elMiniCount = document.getElementById('mapsleads-mini-count');

      if (elTotal) elTotal.textContent = total;
      if (elWebsites) elWebsites.textContent = websites;
      if (elEmails) elEmails.textContent = emails;
      if (elExportCount) elExportCount.textContent = total;
      if (elCopyEmailCount) elCopyEmailCount.textContent = emails;
      if (elMiniCount) elMiniCount.textContent = total;
    });
  }

  /**
   * Locates Google Maps scrollable search results feed
   */
  function findFeedContainer() {
    const selectors = [
      'div[role="feed"]',
      'div.m6QErb[aria-label]',
      'div[aria-label*="Results for"]',
      'div[aria-label*="Search results"]'
    ];

    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el) return el;
    }

    const card = document.querySelector('div.Nv2PK, a.hfpxzc');
    if (card) {
      let parent = card.parentElement;
      while (parent && parent !== document.body) {
        const style = window.getComputedStyle(parent);
        if (style.overflowY === 'scroll' || style.overflowY === 'auto') {
          return parent;
        }
        parent = parent.parentElement;
      }
    }

    return null;
  }

  /**
   * Attaches a lightweight debounced MutationObserver to collect cards as users scroll manually
   */
  function ensureFeedObserver() {
    const feed = findFeedContainer();
    if (!feed || feed === state.observedFeedEl) return;

    if (state.feedObserver) {
      state.feedObserver.disconnect();
    }

    state.observedFeedEl = feed;
    state.feedObserver = new MutationObserver(() => {
      if (state.observerTimer) clearTimeout(state.observerTimer);
      state.observerTimer = setTimeout(() => {
        collectVisibleCards();
      }, 350);
    });

    state.feedObserver.observe(feed, { childList: true, subtree: true });
  }

  /**
   * Scrapes business cards currently in DOM
   */
  function collectVisibleCards() {
    const cardElements = document.querySelectorAll('div.Nv2PK, div[role="article"]');
    let newlyFound = 0;

    cardElements.forEach(card => {
      try {
        const lead = extractLeadFromCard(card);
        if (lead && lead.name && !state.leads.has(lead.id)) {
          state.leads.set(lead.id, lead);
          newlyFound++;
        }
      } catch {
        // Continue processing other cards
      }
    });

    if (newlyFound > 0) {
      updateCountersUI();
      if (state.isDrawerOpen) renderLeadPreviewList();
      schedulePersistLeads();
    }

    return newlyFound;
  }

  /**
   * Extracts clean structured lead data from a Google Maps card
   */
  function extractLeadFromCard(card) {
    // 1. Business Name
    const nameEl = card.querySelector('div.qBF1Pd, .fontHeadlineSmall, a.hfpxzc');
    const name = nameEl ? (nameEl.getAttribute('aria-label') || nameEl.textContent || '').trim() : '';
    if (!name) return null;

    // 2. Maps Place Link (canonicalized for deduplication)
    const linkEl = card.querySelector('a.hfpxzc') || card.querySelector('a[href*="/maps/place/"]');
    const rawMapsUrl = linkEl ? linkEl.href : '';
    const mapsUrl = canonicalizeMapsUrl(rawMapsUrl);

    // 3. Unique Identifier
    const id = mapsUrl || `${name.toLowerCase()}__${(card.textContent || '').trim().slice(0, 60)}`;
    if (state.leads.has(id)) {
      return state.leads.get(id);
    }

    // 4. Rating & Reviews
    let rating = '';
    let reviews = '';
    const ratingEl = card.querySelector('span.MW4etd') || card.querySelector('span[aria-label*="stars"]');
    if (ratingEl) {
      const rawRating = ratingEl.textContent.trim() || ratingEl.getAttribute('aria-label') || '';
      const rMatch = rawRating.match(/\d([.,]\d)?/);
      if (rMatch) rating = rMatch[0].replace(',', '.');
    }

    const reviewsEl = card.querySelector('span.UY7F9') || card.querySelector('span[aria-label*="reviews"]');
    if (reviewsEl) {
      const match = reviewsEl.textContent.match(/[\d,]+/);
      if (match) reviews = match[0].replace(/,/g, '');
    }

    // 5. Website URL (excluding all regional Google domains and unwrapping /url?q= redirects)
    let website = '';
    const websiteEl = card.querySelector('a[data-value="Website"], a[data-item-id="authority"], a.lcr4fd');
    if (websiteEl && websiteEl.href) {
      website = unwrapWebsiteUrl(websiteEl.href);
    }
    if (!website) {
      const allLinks = card.querySelectorAll('a[href^="http"]');
      for (const a of allLinks) {
        const candidate = unwrapWebsiteUrl(a.href);
        if (candidate) {
          website = candidate;
          break;
        }
      }
    }

    // 6. Dedicated Phone span/tel link if present
    let explicitPhone = '';
    const telEl = card.querySelector('a[href^="tel:"]');
    if (telEl) {
      explicitPhone = telEl.getAttribute('href').replace(/^tel:/i, '').trim();
    } else {
      const phoneSpan = card.querySelector('span.UsdlK');
      if (phoneSpan) explicitPhone = phoneSpan.textContent.trim();
    }

    // 7. Category, Address & Phone from LEAF div.W4Efsd rows (avoiding concatenated parent wrappers)
    const allRows = Array.from(card.querySelectorAll('div.W4Efsd'));
    const leafRows = allRows
      .filter(el => !el.querySelector('div.W4Efsd'))
      .map(el => el.textContent.trim())
      .filter(Boolean);

    const { category, address, phone } = parseCardTextRows(leafRows, explicitPhone);

    return {
      id,
      name,
      rating,
      reviews,
      category,
      address,
      phone,
      website,
      mapsUrl,
      email: '',
      allEmails: '',
      instagram: '',
      facebook: '',
      linkedin: '',
      twitter: '',
      enriched: false
    };
  }

  /**
   * Toggles auto-scrolling on Google Maps search list
   */
  function toggleAutoScroll() {
    if (state.isAutoScrolling) {
      stopAutoScroll();
    } else {
      startAutoScroll();
    }
  }

  /**
   * Starts progressive auto-scrolling
   */
  function startAutoScroll() {
    const feed = findFeedContainer();
    if (!feed) {
      showToast('Search Google Maps first to open results feed.');
      return;
    }

    state.isAutoScrolling = true;
    state.noProgressCount = 0;
    state.lastScrollHeight = feed.scrollHeight;

    const btn = document.getElementById('mapsleads-btn-scroll');
    const btnText = document.getElementById('mapsleads-scroll-text');
    const btnIcon = document.getElementById('mapsleads-scroll-icon');

    if (btn) btn.classList.add('running');
    if (btnText) btnText.textContent = 'Stop Auto-Scroll';
    if (btnIcon) btnIcon.innerHTML = ICONS.stop;

    setStatus('Auto-scrolling Google Maps...', 'pulsing');
    collectVisibleCards();

    state.scrollTimer = setInterval(() => {
      const currentFeed = findFeedContainer();
      if (!currentFeed) {
        stopAutoScroll();
        return;
      }

      collectVisibleCards();
      currentFeed.scrollTop += 650;

      const isAtBottom = (currentFeed.scrollTop + currentFeed.clientHeight) >= (currentFeed.scrollHeight - 50);
      const isHeightUnchanged = currentFeed.scrollHeight === state.lastScrollHeight;

      if (isAtBottom && isHeightUnchanged) {
        state.noProgressCount++;
        const endBanner = document.querySelector('span.HlvSq, div.m6QErb[aria-label*="end"]');
        if (endBanner || state.noProgressCount >= 5) {
          stopAutoScroll();
          showToast(`Finished: Reached end of listings (${getFilteredLeads().length} leads)`);
          return;
        }
      } else {
        state.noProgressCount = 0;
        state.lastScrollHeight = currentFeed.scrollHeight;
      }
    }, 1100);
  }

  /**
   * Stops auto-scrolling
   */
  function stopAutoScroll() {
    state.isAutoScrolling = false;
    if (state.scrollTimer) {
      clearInterval(state.scrollTimer);
      state.scrollTimer = null;
    }

    const btn = document.getElementById('mapsleads-btn-scroll');
    const btnText = document.getElementById('mapsleads-scroll-text');
    const btnIcon = document.getElementById('mapsleads-scroll-icon');

    if (btn) btn.classList.remove('running');
    if (btnText) btnText.textContent = 'Auto-Scroll & Collect';
    if (btnIcon) btnIcon.innerHTML = ICONS.play;

    setStatus(`Collected ${getFilteredLeads().length} leads`, 'active');
  }

  /**
   * Handles Extract Emails / Stop Enrichment toggle button
   */
  function handleEnrichButtonClick() {
    if (state.isEnriching) {
      state.cancelEnrichment = true;
      setStatus('Stopping enrichment...', 'idle');
      return;
    }
    handleEnrichEmails();
  }

  /**
   * Updates the Extract Emails button appearance during enrichment
   */
  function setEnrichButtonState(running) {
    const btn = document.getElementById('mapsleads-btn-enrich');
    const text = document.getElementById('mapsleads-enrich-text');
    const icon = document.getElementById('mapsleads-enrich-icon');
    if (!btn) return;
    if (running) {
      btn.classList.add('running');
      if (text) text.textContent = 'Stop Enriching';
      if (icon) icon.innerHTML = ICONS.stop;
    } else {
      btn.classList.remove('running');
      if (text) text.textContent = 'Extract Emails';
      if (icon) icon.innerHTML = ICONS.searchMail;
    }
  }

  /**
   * Enriches leads with emails & social profiles concurrently via background service worker
   */
  async function handleEnrichEmails() {
    if (state.isEnriching) return;

    // Scan currently visible cards first for users who scrolled manually
    collectVisibleCards();

    const eligibleLeads = getFilteredLeads().filter(l => l.website && !l.enriched);

    if (eligibleLeads.length === 0) {
      showToast('No unenriched websites found to extract emails from.');
      return;
    }

    state.isEnriching = true;
    state.cancelEnrichment = false;
    setEnrichButtonState(true);

    const progressWrap = document.getElementById('mapsleads-progress-wrap');
    const progressLabel = document.getElementById('mapsleads-progress-label');
    const progressPercent = document.getElementById('mapsleads-progress-percent');
    const progressFill = document.getElementById('mapsleads-progress-fill');

    if (progressWrap) progressWrap.classList.add('active');
    if (progressFill) progressFill.style.width = '0%';
    if (progressPercent) progressPercent.textContent = '0%';
    if (progressLabel) progressLabel.textContent = `Enriching 0/${eligibleLeads.length}...`;

    setStatus('Extracting emails from websites...', 'pulsing');

    let processed = 0;
    let emailsFoundInRun = 0;
    let nextIndex = 0;
    let hitQuotaLimit = false;
    let quotaMessage = '';
    const total = eligibleLeads.length;
    const runEpoch = state.sessionEpoch;

    // Limit concurrency so Free-tier users never race past their remaining daily quota
    const remainingFree = state.userPlan === 'pro'
      ? ENRICH_CONCURRENCY
      : Math.max(1, Math.min(ENRICH_CONCURRENCY, state.freeLimit - ((state.dailyUsage && state.dailyUsage.count) || 0)));
    const workerCount = Math.min(remainingFree, total);

    async function runWorker() {
      while (!state.cancelEnrichment && !hitQuotaLimit && state.sessionEpoch === runEpoch) {
        // Re-check local quota before dispatching next request on Free tier
        if (state.userPlan !== 'pro' && ((state.dailyUsage && state.dailyUsage.count) || 0) >= state.freeLimit) {
          hitQuotaLimit = true;
          quotaMessage = `Free daily limit (${state.freeLimit} leads) reached. Upgrade to Pro for unlimited leads.`;
          break;
        }

        const currentIdx = nextIndex++;
        if (currentIdx >= total) break;
        const lead = eligibleLeads[currentIdx];

        try {
          const response = await chrome.runtime.sendMessage({
            type: 'ENRICH_SINGLE_LEAD',
            url: lead.website
          });

          // Discard late results if the user cleared the session while this request was in flight
          if (state.sessionEpoch !== runEpoch) break;

          if (response && response.limitReached) {
            hitQuotaLimit = true;
            quotaMessage = response.message || `Free daily limit (${state.freeLimit} leads) reached.`;
            break;
          }

          if (response && response.success && response.data) {
            const data = response.data;
            lead.email = data.emails[0] || '';
            lead.allEmails = data.emails.join(', ');
            lead.instagram = data.socials.instagram || '';
            lead.facebook = data.socials.facebook || '';
            lead.linkedin = data.socials.linkedin || '';
            lead.twitter = data.socials.twitter || '';
            lead.enriched = true;
            if (lead.email) emailsFoundInRun++;

            if (state.leads.has(lead.id)) {
              state.leads.set(lead.id, lead);
            }
            if (response.dailyUsage) state.dailyUsage = response.dailyUsage;
            updatePlanBadge();
          }
        } catch (err) {
          console.warn(`[MapsLeads] Error enriching lead ${lead.name}:`, err);
        }

        if (state.sessionEpoch !== runEpoch) break;

        processed++;
        const percent = Math.round((processed / total) * 100);
        if (progressLabel) progressLabel.textContent = `Enriching ${processed}/${total}...`;
        if (progressPercent) progressPercent.textContent = `${percent}%`;
        if (progressFill) progressFill.style.width = `${percent}%`;
        updateCountersUI();
      }
    }

    const workers = Array.from({ length: workerCount }, () => runWorker());
    await Promise.all(workers);

    const wasCancelled = state.cancelEnrichment;
    const wasCleared = state.sessionEpoch !== runEpoch;
    state.isEnriching = false;
    state.cancelEnrichment = false;
    setEnrichButtonState(false);
    if (progressWrap) progressWrap.classList.remove('active');

    if (wasCleared) return;

    schedulePersistLeads();
    if (state.isDrawerOpen) renderLeadPreviewList();

    if (hitQuotaLimit) {
      showUpgradeModal(`Daily Free Quota Reached (${state.freeLimit}/${state.freeLimit})`);
      showToast(quotaMessage, 4500);
      setStatus('Daily Free Quota Limit Reached', 'idle');
    } else if (wasCancelled) {
      setStatus(`Enrichment stopped (${processed}/${total} done)`, 'active');
      showToast(`Stopped enrichment after ${processed} sites (${emailsFoundInRun} emails found)`);
    } else {
      setStatus(`Enriched ${processed} websites (${emailsFoundInRun} emails)`, 'active');
      showToast(`Enriched ${processed} websites — found ${emailsFoundInRun} emails!`);
    }
  }

  /**
   * Triggers a file download via Blob URL
   */
  function triggerFileDownload(content, mimeType, filename) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const downloadLink = document.createElement('a');
    downloadLink.href = url;
    downloadLink.download = filename;
    document.body.appendChild(downloadLink);
    downloadLink.click();
    document.body.removeChild(downloadLink);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /**
   * Returns local YYYY-MM-DD date string for export filenames
   */
  function getLocalDateString() {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  /**
   * Generates and downloads a clean, formula-safe RFC 4180 CSV file
   */
  function handleExportCSV() {
    collectVisibleCards();
    const leads = getFilteredLeads();

    if (leads.length === 0) {
      showToast('No matching leads to export. Scroll Maps or adjust filters.');
      return;
    }

    const csvContent = buildCsvContent(leads);
    const dateStr = getLocalDateString();
    const querySlug = getSearchQuerySlug();
    const filename = `maps-leads${querySlug}-${dateStr}.csv`;

    triggerFileDownload(csvContent, 'text/csv;charset=utf-8;', filename);
    showToast(`Exported ${leads.length} leads to ${filename}!`);
    setStatus(`Exported ${leads.length} leads to CSV`, 'active');
  }

  /**
   * Generates and downloads a structured JSON file
   */
  function handleExportJSON() {
    collectVisibleCards();
    const leads = getFilteredLeads();

    if (leads.length === 0) {
      showToast('No matching leads to export.');
      return;
    }

    const cleanLeads = leads.map(({ id, enriched, ...rest }) => rest);
    const jsonContent = JSON.stringify(cleanLeads, null, 2);
    const dateStr = getLocalDateString();
    const querySlug = getSearchQuerySlug();
    const filename = `maps-leads${querySlug}-${dateStr}.json`;

    triggerFileDownload(jsonContent, 'application/json;charset=utf-8;', filename);
    showToast(`Exported ${leads.length} leads to ${filename}!`);
    setStatus(`Exported ${leads.length} leads to JSON`, 'active');
  }

  /**
   * Copies all unique extracted emails from matching leads to the clipboard
   */
  async function handleCopyEmails() {
    const leads = getFilteredLeads();
    const uniqueEmails = new Set();

    for (const lead of leads) {
      if (lead.allEmails) {
        lead.allEmails.split(',').map(e => e.trim()).filter(Boolean).forEach(e => uniqueEmails.add(e));
      } else if (lead.email) {
        uniqueEmails.add(lead.email);
      }
    }

    if (uniqueEmails.size === 0) {
      showToast('No emails extracted yet. Click "Extract Emails" first.');
      return;
    }

    const text = Array.from(uniqueEmails).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      showToast(`Copied ${uniqueEmails.size} unique email${uniqueEmails.size === 1 ? '' : 's'} to clipboard!`);
    } catch {
      // Fallback for clipboard permission restrictions
      let copied = false;
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      try {
        ta.select();
        copied = document.execCommand('copy');
      } catch {
        copied = false;
      } finally {
        document.body.removeChild(ta);
      }
      showToast(
        copied
          ? `Copied ${uniqueEmails.size} unique email${uniqueEmails.size === 1 ? '' : 's'} to clipboard!`
          : 'Could not access clipboard. Use Export CSV instead.'
      );
    }
  }

  /**
   * Instant cross-tab sync via chrome.storage.onChanged (works on all 13 Google Maps domains)
   */
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') return;

    let planChanged = false;
    let filtersChanged = false;

    if (changes.userPlan || changes.licenseInfo || changes.trialInfo) {
      fetchInitialStatus();
      return;
    }
    if (changes.dailyUsage && changes.dailyUsage.newValue) {
      state.dailyUsage = changes.dailyUsage.newValue;
      planChanged = true;
    }
    if (changes.settings && changes.settings.newValue) {
      state.settings = { ...state.settings, ...changes.settings.newValue };
      syncFilterControlsFromSettings();
      filtersChanged = true;
    }

    if (planChanged) updatePlanBadge();
    if (filtersChanged) {
      updateCountersUI();
      if (state.isDrawerOpen) renderLeadPreviewList();
    }
  });

  /**
   * Listen for messages from popup.js and background.js
   */
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'POPUP_GET_LEADS_COUNT') {
      const filtered = getFilteredLeads();
      const websites = filtered.filter(l => l.website).length;
      const emails = filtered.filter(l => l.email).length;
      sendResponse({
        count: filtered.length,
        totalRaw: state.leads.size,
        websites,
        emails,
        isAutoScrolling: state.isAutoScrolling,
        isEnriching: state.isEnriching
      });
    } else if (message.type === 'STATE_UPDATED' || message.type === 'PLAN_UPDATED') {
      if (message.userPlan) state.userPlan = message.userPlan;
      if (message.planSource) state.planSource = message.planSource;
      if (message.trialStatus) state.trialStatus = message.trialStatus;
      if (typeof message.checkoutEnabled === 'boolean') state.checkoutEnabled = message.checkoutEnabled;
      if (message.dailyUsage) state.dailyUsage = message.dailyUsage;
      if (message.freeLimit) state.freeLimit = message.freeLimit;
      if (message.settings) state.settings = { ...state.settings, ...message.settings };
      syncFilterControlsFromSettings();
      updatePlanBadge();
      updateCountersUI();
      if (state.isDrawerOpen) renderLeadPreviewList();
      sendResponse({ updated: true });
    } else if (message.type === 'TRIGGER_AUTO_SCROLL') {
      toggleAutoScroll();
      sendResponse({ isAutoScrolling: state.isAutoScrolling });
    } else if (message.type === 'TRIGGER_ENRICH') {
      handleEnrichButtonClick();
      sendResponse({ isEnriching: state.isEnriching });
    } else if (message.type === 'TRIGGER_EXPORT') {
      handleExportCSV();
      sendResponse({ exported: true });
    }
  });

  // Inject the HUD when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', createHUD);
  } else {
    createHUD();
  }

  // Periodic check to ensure HUD & feed observer remain active during Google Maps SPA transitions
  setInterval(() => {
    if (!document.getElementById('mapsleads-dock')) {
      createHUD();
    } else {
      ensureFeedObserver();
    }
  }, 2500);

})();
