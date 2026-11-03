/**
 * content.js - MapsLeads Floating HUD & Extraction Engine
 * 
 * Injects a non-intrusive floating SaaS dock directly onto Google Maps
 * to automate scrolling, extract business details, trigger background email
 * enrichment, and export to CSV.
 */

(function () {
  'use strict';

  // Prevent multiple injections
  if (window.__mapsLeadsLoaded) return;
  window.__mapsLeadsLoaded = true;

  // State Management
  const state = {
    leads: new Map(), // key: unique identifier, value: lead object
    isAutoScrolling: false,
    isEnriching: false,
    scrollTimer: null,
    noProgressCount: 0,
    lastScrollHeight: 0,
    userPlan: 'free',
    dailyUsage: { date: '', count: 0 },
    freeLimit: 25,
    settings: {
      includeSocial: true,
      filterNoWebsite: false,
      deepSearch: true
    }
  };

  /**
   * SVGs for icons
   */
  const ICONS = {
    logo: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>`,
    play: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>`,
    stop: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 6h12v12H6z"/></svg>`,
    searchMail: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path><polyline points="22,6 12,13 2,6"></polyline></svg>`,
    download: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>`,
    minus: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
    maximize: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>`
  };

  /**
   * Builds the Floating Dock DOM
   */
  function createHUD() {
    if (document.getElementById('mapsleads-dock')) return;

    const dock = document.createElement('div');
    dock.id = 'mapsleads-dock';
    dock.innerHTML = `
      <!-- Minimized pill trigger -->
      <div class="mapsleads-mini-trigger" id="mapsleads-trigger-expand" title="Open MapsLeads Extractor">
        <span class="mapsleads-logo-icon">${ICONS.logo}</span>
        <span>MapsLeads (<span id="mapsleads-mini-count">0</span>)</span>
      </div>

      <!-- Main Dock Panel -->
      <div class="mapsleads-panel">
        <div class="mapsleads-toast" id="mapsleads-toast"></div>

        <!-- Header -->
        <div class="mapsleads-header">
          <div class="mapsleads-brand">
            <span class="mapsleads-logo-icon">${ICONS.logo}</span>
            <span>MapsLeads</span>
            <span class="mapsleads-badge" id="mapsleads-plan-badge" title="Click to upgrade or manage license">FREE</span>
          </div>
          <div class="mapsleads-header-actions">
            <button class="mapsleads-icon-btn" id="mapsleads-btn-minimize" title="Minimize Dock">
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

          <!-- Upgrade / License Modal Banner (Shown on Free Quota Reached or Badge Click) -->
          <div class="mapsleads-upgrade-modal" id="mapsleads-upgrade-modal">
            <div class="mapsleads-upgrade-header">
              <span class="mapsleads-upgrade-title" id="mapsleads-upgrade-title">Daily Free Quota Reached (25/25)</span>
              <button class="mapsleads-upgrade-close" id="mapsleads-upgrade-close" title="Close">&times;</button>
            </div>
            <p class="mapsleads-upgrade-desc" id="mapsleads-upgrade-desc">
              Unlock unlimited daily email &amp; social extractions with MapsLeads Pro.
            </p>
            <div class="mapsleads-upgrade-actions">
              <button class="mapsleads-btn mapsleads-btn-primary" id="mapsleads-modal-checkout" type="button">
                Activate Free Early-Access Pro
              </button>
              <div class="mapsleads-modal-key-row">
                <input
                  type="text"
                  id="mapsleads-modal-key-input"
                  class="mapsleads-modal-input"
                  placeholder="Or paste license key (e.g. PRO-...)"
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
            <button class="mapsleads-btn mapsleads-btn-primary" id="mapsleads-btn-scroll">
              <span id="mapsleads-scroll-icon">${ICONS.play}</span>
              <span id="mapsleads-scroll-text">Auto-Scroll & Collect</span>
            </button>

            <button class="mapsleads-btn mapsleads-btn-secondary" id="mapsleads-btn-enrich">
              ${ICONS.searchMail}
              <span>Extract Emails</span>
            </button>

            <button class="mapsleads-btn mapsleads-btn-export" id="mapsleads-btn-export">
              ${ICONS.download}
              <span>Export CSV (<span id="mapsleads-export-count">0</span>)</span>
            </button>
          </div>
        </div>

        <!-- Footer -->
        <div class="mapsleads-footer">
          <div class="mapsleads-status">
            <span class="mapsleads-status-dot" id="mapsleads-status-dot"></span>
            <span id="mapsleads-status-text">Ready to extract</span>
          </div>
          <span id="mapsleads-quota-text">Quota: 0/25</span>
        </div>
      </div>
    `;

    document.body.appendChild(dock);
    attachHUDListeners();
    fetchInitialStatus();
  }

  /**
   * Shows or hides the inline Pro Upgrade modal inside the floating dock
   */
  function showUpgradeModal(titleText = 'Daily Free Quota Reached (25/25)') {
    const modal = document.getElementById('mapsleads-upgrade-modal');
    const title = document.getElementById('mapsleads-upgrade-title');
    const feedback = document.getElementById('mapsleads-modal-feedback');
    if (!modal) return;
    if (title) title.textContent = titleText;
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
   * Attaches event listeners to HUD elements
   */
  function attachHUDListeners() {
    const dock = document.getElementById('mapsleads-dock');
    const btnScroll = document.getElementById('mapsleads-btn-scroll');
    const btnEnrich = document.getElementById('mapsleads-btn-enrich');
    const btnExport = document.getElementById('mapsleads-btn-export');
    const btnMinimize = document.getElementById('mapsleads-btn-minimize');
    const triggerExpand = document.getElementById('mapsleads-trigger-expand');
    const planBadge = document.getElementById('mapsleads-plan-badge');
    const modalClose = document.getElementById('mapsleads-upgrade-close');
    const modalCheckout = document.getElementById('mapsleads-modal-checkout');
    const modalKeyInput = document.getElementById('mapsleads-modal-key-input');
    const modalBtnActivate = document.getElementById('mapsleads-modal-btn-activate');
    const modalFeedback = document.getElementById('mapsleads-modal-feedback');

    btnScroll.addEventListener('click', toggleAutoScroll);
    btnEnrich.addEventListener('click', handleEnrichEmails);
    btnExport.addEventListener('click', handleExportCSV);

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
        const res = await chrome.runtime.sendMessage({ type: 'OPEN_CHECKOUT' });
        if (res && res.earlyAccessActivated) {
          state.userPlan = 'pro';
          updatePlanBadge();
          hideUpgradeModal();
          showToast('Early-Access Pro activated! Unlimited extractions unlocked.');
          setStatus('Pro Unlimited active', 'active');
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
   * Shows a toast notification on the dock
   */
  function showToast(message, duration = 3000) {
    const toast = document.getElementById('mapsleads-toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('visible');
    setTimeout(() => {
      toast.classList.remove('visible');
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
   * Fetches initial settings, quota, and plan from background
   */
  async function fetchInitialStatus() {
    try {
      const response = await chrome.runtime.sendMessage({ type: 'GET_STATUS' });
      if (response && response.success) {
        state.userPlan = response.userPlan;
        state.dailyUsage = response.dailyUsage;
        state.freeLimit = response.freeLimit;
        state.settings = response.settings;
        updatePlanBadge();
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

    if (state.userPlan === 'pro') {
      badge.textContent = 'PRO';
      badge.className = 'mapsleads-badge pro';
      quota.textContent = 'Pro: Unlimited';
      hideUpgradeModal();
    } else {
      badge.textContent = 'FREE';
      badge.className = 'mapsleads-badge';
      quota.textContent = `Daily: ${state.dailyUsage.count}/${state.freeLimit}`;
    }
  }

  /**
   * Updates counters on the HUD UI (batched via requestAnimationFrame)
   */
  function updateCountersUI() {
    requestAnimationFrame(() => {
      const total = state.leads.size;
      let websites = 0;
      let emails = 0;

      for (const lead of state.leads.values()) {
        if (lead.website) websites++;
        if (lead.email) emails++;
      }

      const elTotal = document.getElementById('mapsleads-stat-total');
      const elWebsites = document.getElementById('mapsleads-stat-websites');
      const elEmails = document.getElementById('mapsleads-stat-emails');
      const elExportCount = document.getElementById('mapsleads-export-count');
      const elMiniCount = document.getElementById('mapsleads-mini-count');

      if (elTotal) elTotal.textContent = total;
      if (elWebsites) elWebsites.textContent = websites;
      if (elEmails) elEmails.textContent = emails;
      if (elExportCount) elExportCount.textContent = total;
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

    // Fallback: look for scrollable parent of business cards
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
   * Scrapes business cards currently in DOM
   */
  function collectVisibleCards() {
    // Standard Google Maps card selectors
    const cardElements = document.querySelectorAll('div.Nv2PK, div[role="article"]');
    let newlyFound = 0;

    cardElements.forEach(card => {
      try {
        const lead = extractLeadFromCard(card);
        if (lead && lead.name && !state.leads.has(lead.id)) {
          // Check user setting "Filter out listings without websites"
          if (state.settings.filterNoWebsite && !lead.website) {
            return;
          }
          state.leads.set(lead.id, lead);
          newlyFound++;
        }
      } catch (err) {
        // Continue processing other cards
      }
    });

    if (newlyFound > 0) {
      updateCountersUI();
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

    // 2. Maps Place Link
    const linkEl = card.querySelector('a.hfpxzc') || card.querySelector('a[href*="/maps/place/"]');
    const mapsUrl = linkEl ? linkEl.href : '';

    // 3. Unique Identifier
    const id = mapsUrl || `${name}__${card.textContent.slice(0, 50)}`;

    // If already extracted, return existing
    if (state.leads.has(id)) {
      return state.leads.get(id);
    }

    // 4. Rating & Reviews
    let rating = '';
    let reviews = '';
    const ratingEl = card.querySelector('span.MW4etd') || card.querySelector('span[aria-label*="stars"]');
    if (ratingEl) {
      rating = ratingEl.textContent.trim();
    }

    const reviewsEl = card.querySelector('span.UY7F9') || card.querySelector('span[aria-label*="reviews"]');
    if (reviewsEl) {
      const match = reviewsEl.textContent.match(/[\d,]+/);
      if (match) reviews = match[0].replace(/,/g, '');
    }

    // 5. Website URL
    let website = '';
    const websiteEl = card.querySelector('a[data-value="Website"], a[data-item-id="authority"], a.lcr4fd');
    if (websiteEl && websiteEl.href) {
      website = websiteEl.href;
    } else {
      // Find non-google href
      const allLinks = card.querySelectorAll('a[href^="http"]');
      for (const a of allLinks) {
        if (!a.href.includes('google.com') && !a.href.includes('goo.gl')) {
          website = a.href;
          break;
        }
      }
    }

    // 6. Category, Address & Phone from textual rows
    let category = '';
    let address = '';
    let phone = '';

    const textRows = card.querySelectorAll('div.W4Efsd');
    const rowTexts = [];
    textRows.forEach(row => {
      const text = row.textContent.trim();
      if (text && !rowTexts.includes(text)) rowTexts.push(text);
    });

    // Parse category (first info row)
    if (rowTexts.length > 0) {
      const parts = rowTexts[0].split(/[·•]/).map(s => s.trim());
      // Category is typically the item immediately after rating or first token
      if (parts.length > 1) {
        category = parts[parts.length - 1];
      } else {
        category = parts[0];
      }
    }

    // Phone regex
    const phoneRegex = /(?:\+?\d{1,3}[-.\s]?)?\(?\d{2,4}\)?[-.\s]?\d{3,4}[-.\s]?\d{3,4}/;

    // Scan rows for phone and address
    for (const t of rowTexts) {
      const phoneMatch = t.match(phoneRegex);
      if (phoneMatch && !phone) {
        phone = phoneMatch[0].trim();
      }
      // Address heuristic: contains digits and commas or street keywords
      if (!address && t.length > 10 && /\d/.test(t) && !t.includes('Open') && !t.includes('Closed')) {
        address = t.replace(phone || '', '').replace(/[·•]/g, ' ').trim();
      }
    }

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

    // Run first collection
    collectVisibleCards();

    // Scroll interval loop
    state.scrollTimer = setInterval(() => {
      const currentFeed = findFeedContainer();
      if (!currentFeed) {
        stopAutoScroll();
        return;
      }

      collectVisibleCards();

      // Scroll smoothly down
      currentFeed.scrollTop += 650;

      // Check if end of list was reached
      const isAtBottom = (currentFeed.scrollTop + currentFeed.clientHeight) >= (currentFeed.scrollHeight - 50);
      const isHeightUnchanged = currentFeed.scrollHeight === state.lastScrollHeight;

      if (isAtBottom && isHeightUnchanged) {
        state.noProgressCount++;
        // Check for "You've reached the end of the list"
        const endBanner = document.querySelector('span.HlvSq, div.m6QErb[aria-label*="end"]');
        if (endBanner || state.noProgressCount >= 5) {
          stopAutoScroll();
          showToast(`Finished: Reached end of listings (${state.leads.size} leads)`);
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

    setStatus(`Collected ${state.leads.size} leads`, 'active');
  }

  /**
   * Enriches leads with emails & social profiles via background service worker
   */
  async function handleEnrichEmails() {
    if (state.isEnriching) return;

    // Collect unenriched leads with valid websites
    const eligibleLeads = Array.from(state.leads.values()).filter(l => l.website && !l.enriched);

    if (eligibleLeads.length === 0) {
      showToast('No unenriched websites found to extract emails from.');
      return;
    }

    state.isEnriching = true;
    const progressWrap = document.getElementById('mapsleads-progress-wrap');
    const progressLabel = document.getElementById('mapsleads-progress-label');
    const progressPercent = document.getElementById('mapsleads-progress-percent');
    const progressFill = document.getElementById('mapsleads-progress-fill');
    const btnEnrich = document.getElementById('mapsleads-btn-enrich');

    if (progressWrap) progressWrap.classList.add('active');
    if (btnEnrich) btnEnrich.disabled = true;

    setStatus('Extracting emails from websites...', 'pulsing');

    let processed = 0;
    let hitQuotaLimit = false;
    const total = eligibleLeads.length;

    for (const lead of eligibleLeads) {
      try {
        const response = await chrome.runtime.sendMessage({
          type: 'ENRICH_SINGLE_LEAD',
          url: lead.website
        });

        if (response && response.limitReached) {
          hitQuotaLimit = true;
          showUpgradeModal(`Daily Free Quota Reached (${state.freeLimit}/${state.freeLimit})`);
          showToast(response.message, 4500);
          setStatus('Daily Free Quota Limit Reached', 'idle');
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

          // Update state
          state.leads.set(lead.id, lead);
          state.dailyUsage = response.dailyUsage;
          updatePlanBadge();
        }
      } catch (err) {
        console.warn(`[MapsLeads] Error enriching lead ${lead.name}:`, err);
      }

      processed++;
      const percent = Math.round((processed / total) * 100);
      if (progressLabel) progressLabel.textContent = `Enriching ${processed}/${total}...`;
      if (progressPercent) progressPercent.textContent = `${percent}%`;
      if (progressFill) progressFill.style.width = `${percent}%`;
      updateCountersUI();
    }

    state.isEnriching = false;
    if (btnEnrich) btnEnrich.disabled = false;
    if (progressWrap) progressWrap.classList.remove('active');

    if (!hitQuotaLimit) {
      setStatus(`Enrichment complete (${state.leads.size} leads)`, 'active');
      showToast(`Enriched ${processed} business websites!`);
    }
  }

  /**
   * Generates and downloads a clean RFC 4180 CSV file
   */
  function handleExportCSV() {
    if (state.leads.size === 0) {
      showToast('No leads collected yet. Start auto-scroll first!');
      return;
    }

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

    for (const lead of state.leads.values()) {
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

    // Format CSV lines with proper quotes escaping
    const csvContent = '\uFEFF' + rows.map(row => {
      return row.map(val => {
        const str = String(val).replace(/"/g, '""');
        return `"${str}"`;
      }).join(',');
    }).join('\r\n');

    // Trigger download
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const dateStr = new Date().toISOString().slice(0, 10);
    const filename = `maps-leads-${dateStr}.csv`;

    const downloadLink = document.createElement('a');
    downloadLink.href = url;
    downloadLink.download = filename;
    document.body.appendChild(downloadLink);
    downloadLink.click();
    document.body.removeChild(downloadLink);
    URL.revokeObjectURL(url);

    showToast(`Exported ${state.leads.size} leads to ${filename}!`);
    setStatus(`Exported ${state.leads.size} leads to CSV`, 'active');
  }

  /**
   * Listen for messages from popup.js and background.js
   */
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'POPUP_GET_LEADS_COUNT') {
      sendResponse({ count: state.leads.size });
    } else if (message.type === 'PLAN_UPDATED') {
      state.userPlan = message.userPlan || 'free';
      if (message.dailyUsage) state.dailyUsage = message.dailyUsage;
      if (message.freeLimit) state.freeLimit = message.freeLimit;
      updatePlanBadge();
      sendResponse({ updated: true });
    } else if (message.type === 'TRIGGER_AUTO_SCROLL') {
      toggleAutoScroll();
      sendResponse({ isAutoScrolling: state.isAutoScrolling });
    } else if (message.type === 'TRIGGER_ENRICH') {
      handleEnrichEmails();
      sendResponse({ started: true });
    } else if (message.type === 'TRIGGER_EXPORT') {
      handleExportCSV();
      sendResponse({ exported: true });
    }
    return true;
  });

  // Inject the HUD when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', createHUD);
  } else {
    createHUD();
  }

  // Periodic check to ensure HUD remains active during single page app transitions
  setInterval(() => {
    if (!document.getElementById('mapsleads-dock')) {
      createHUD();
    }
  }, 2500);

})();
