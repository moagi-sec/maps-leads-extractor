/**
 * popup.js - MapsLeads Extension Popup Controller
 *
 * Manages user settings, Pro license key activation/deactivation,
 * daily usage displays, and live active Google Maps tab controls.
 */

document.addEventListener('DOMContentLoaded', async () => {
  // Elements
  const planBadge = document.getElementById('plan-badge');
  const usageVal = document.getElementById('usage-val');
  const limitVal = document.getElementById('limit-val');
  const usageBar = document.getElementById('usage-bar');
  const planNameText = document.getElementById('plan-name-text');
  const proBox = document.getElementById('pro-box');
  const proTitle = document.getElementById('pro-title');
  const proPrice = document.getElementById('pro-price');
  const proDesc = document.getElementById('pro-desc');

  const activeTabCard = document.getElementById('active-tab-card');
  const activeTabStats = document.getElementById('active-tab-stats');
  const btnTabScroll = document.getElementById('btn-tab-scroll');
  const btnTabEnrich = document.getElementById('btn-tab-enrich');
  const btnTabExport = document.getElementById('btn-tab-export');

  const freeUpgradeActions = document.getElementById('free-upgrade-actions');
  const btnCheckout = document.getElementById('btn-checkout');
  const btnProText = document.getElementById('btn-pro-text');
  const btnToggleKeyInput = document.getElementById('btn-toggle-key-input');
  const licenseFormWrap = document.getElementById('license-form-wrap');
  const licenseKeyInput = document.getElementById('license-key-input');
  const btnActivateKey = document.getElementById('btn-activate-key');
  const licenseFeedback = document.getElementById('license-feedback');

  const proActiveMeta = document.getElementById('pro-active-meta');
  const proKeyMasked = document.getElementById('pro-key-masked');
  const btnDeactivateKey = document.getElementById('btn-deactivate-key');

  const toggleSocial = document.getElementById('toggle-social');
  const toggleFilterWebsite = document.getElementById('toggle-filter-website');
  const toggleDeepSearch = document.getElementById('toggle-deep-search');
  const selectMinRating = document.getElementById('select-min-rating');

  const btnOpenMaps = document.getElementById('btn-open-maps');
  const toast = document.getElementById('popup-toast');

  let currentPlan = 'free';
  let activeMapsTabId = null;
  let toastTimer = null;

  function showToast(msg) {
    if (!toast) return;
    if (toastTimer) clearTimeout(toastTimer);
    toast.textContent = msg;
    toast.style.display = 'block';
    toastTimer = setTimeout(() => {
      toast.style.display = 'none';
      toastTimer = null;
    }, 2400);
  }

  function setLicenseFeedback(msg, type = '') {
    if (!licenseFeedback) return;
    licenseFeedback.textContent = msg;
    licenseFeedback.className = 'license-feedback';
    if (type) licenseFeedback.classList.add(type);
  }

  /**
   * Probes the currently active tab to check if MapsLeads content script is running
   */
  async function refreshActiveMapsTab() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab || !tab.id) {
        activeMapsTabId = null;
        activeTabCard.classList.remove('visible');
        return;
      }

      const info = await chrome.tabs.sendMessage(tab.id, { type: 'POPUP_GET_LEADS_COUNT' });
      if (info && typeof info.count === 'number') {
        activeMapsTabId = tab.id;
        activeTabCard.classList.add('visible');
        activeTabStats.textContent = `${info.count} leads · ${info.emails || 0} emails`;
        btnTabScroll.textContent = info.isAutoScrolling ? 'Stop Scroll' : 'Auto-Scroll';
        btnTabEnrich.textContent = info.isEnriching ? 'Stop Enrich' : 'Enrich';
      } else {
        activeMapsTabId = null;
        activeTabCard.classList.remove('visible');
      }
    } catch {
      activeMapsTabId = null;
      activeTabCard.classList.remove('visible');
    }
  }

  /**
   * Refreshes the popup display from background state
   */
  async function refreshState() {
    try {
      const res = await chrome.runtime.sendMessage({ type: 'GET_STATUS' });
      if (!res || !res.success) return;

      currentPlan = res.userPlan || 'free';
      const earlyAccess = !!res.earlyAccessMode;
      const count = (res.dailyUsage && res.dailyUsage.count) || 0;
      const limit = res.freeLimit || 25;
      const settings = res.settings || {};
      const licenseInfo = res.licenseInfo || null;

      if (currentPlan === 'pro') {
        planBadge.textContent = 'PRO';
        planBadge.className = 'badge pro';
        usageVal.textContent = count;
        limitVal.textContent = '∞';
        usageBar.style.width = '100%';
        planNameText.textContent = 'Pro Unlimited';

        proBox.classList.add('active-pro');
        proTitle.textContent = 'Pro Unlimited Active';
        proPrice.textContent = 'Verified';
        proDesc.textContent = 'You have unlimited business lead scraping, deep email discovery, and full export capabilities enabled.';
        freeUpgradeActions.style.display = 'none';
        proActiveMeta.classList.add('visible');
        proKeyMasked.textContent = (licenseInfo && licenseInfo.maskedKey) ? licenseInfo.maskedKey : 'PRO-ACTIVE';
      } else {
        planBadge.textContent = 'FREE';
        planBadge.className = 'badge';
        usageVal.textContent = count;
        limitVal.textContent = limit;
        const pct = Math.min(100, Math.round((count / limit) * 100));
        usageBar.style.width = `${pct}%`;
        planNameText.textContent = 'Free Basic Tier';

        proBox.classList.remove('active-pro');
        proTitle.textContent = 'Early Adopter Pro Plan';
        proPrice.textContent = earlyAccess ? 'Free in Early Access' : '$19 / month';
        proDesc.textContent = 'Unlock unlimited daily extractions, deep email finding across subpages, and fast social profiles.';
        if (btnProText) {
          btnProText.textContent = earlyAccess ? 'Activate Free Early-Access Pro' : 'Get Pro License — $19/mo';
        }
        freeUpgradeActions.style.display = 'flex';
        proActiveMeta.classList.remove('visible');
      }

      // Settings
      toggleSocial.checked = settings.includeSocial !== false;
      toggleFilterWebsite.checked = !!settings.filterNoWebsite;
      toggleDeepSearch.checked = settings.deepSearch !== false;
      if (selectMinRating) {
        selectMinRating.value = String(settings.minRating || 0);
      }
    } catch (err) {
      console.warn('[MapsLeads Popup] Failed to get state:', err);
    }
  }

  /**
   * Saves settings whenever a switch or dropdown changes
   */
  async function saveSettings() {
    const settings = {
      includeSocial: toggleSocial.checked,
      filterNoWebsite: toggleFilterWebsite.checked,
      deepSearch: toggleDeepSearch.checked,
      minRating: selectMinRating ? (parseFloat(selectMinRating.value) || 0) : 0
    };

    try {
      await chrome.runtime.sendMessage({
        type: 'SAVE_SETTINGS',
        settings
      });
      showToast('Settings saved');
      await refreshActiveMapsTab();
    } catch (err) {
      console.error('[MapsLeads Popup] Failed to save settings:', err);
    }
  }

  // Settings listeners
  toggleSocial.addEventListener('change', saveSettings);
  toggleFilterWebsite.addEventListener('change', saveSettings);
  toggleDeepSearch.addEventListener('change', saveSettings);
  if (selectMinRating) {
    selectMinRating.addEventListener('change', saveSettings);
  }

  // Live Active Maps Tab actions
  btnTabScroll.addEventListener('click', async () => {
    if (!activeMapsTabId) return;
    try {
      const res = await chrome.tabs.sendMessage(activeMapsTabId, { type: 'TRIGGER_AUTO_SCROLL' });
      await refreshActiveMapsTab();
      if (res && res.isAutoScrolling) {
        showToast('Auto-scroll started');
      } else {
        showToast('Auto-scroll stopped');
      }
    } catch {
      showToast('Could not reach Maps tab');
    }
  });

  btnTabEnrich.addEventListener('click', async () => {
    if (!activeMapsTabId) return;
    try {
      const wasEnriching = btnTabEnrich.textContent === 'Stop Enrich';
      const res = await chrome.tabs.sendMessage(activeMapsTabId, { type: 'TRIGGER_ENRICH' });
      await refreshActiveMapsTab();
      if (wasEnriching) {
        showToast('Stopping enrichment...');
      } else if (res && res.isEnriching) {
        showToast('Email enrichment started');
      } else {
        showToast('No unenriched websites found');
      }
    } catch {
      showToast('Could not reach Maps tab');
    }
  });

  btnTabExport.addEventListener('click', async () => {
    if (!activeMapsTabId) return;
    try {
      await chrome.tabs.sendMessage(activeMapsTabId, { type: 'TRIGGER_EXPORT' });
      showToast('Triggered CSV export');
    } catch {
      showToast('Could not reach Maps tab');
    }
  });

  // Open Checkout page or activate Early-Access Pro
  btnCheckout.addEventListener('click', async () => {
    try {
      const res = await chrome.runtime.sendMessage({ type: 'OPEN_CHECKOUT' });
      if (res && res.earlyAccessActivated) {
        showToast('Early-Access Pro activated!');
        await refreshState();
      }
    } catch (err) {
      console.error('[MapsLeads Popup] Checkout error:', err);
    }
  });

  // Expand / collapse license key input form
  btnToggleKeyInput.addEventListener('click', () => {
    const isOpen = licenseFormWrap.classList.toggle('open');
    if (isOpen) {
      setLicenseFeedback('');
      licenseKeyInput.focus();
    }
  });

  // Activate license key
  async function handleActivateKey() {
    const rawKey = (licenseKeyInput.value || '').trim();
    if (!rawKey) {
      setLicenseFeedback('Please enter your license key.', 'error');
      return;
    }

    btnActivateKey.disabled = true;
    btnActivateKey.textContent = 'Verifying...';
    setLicenseFeedback('');

    try {
      const res = await chrome.runtime.sendMessage({
        type: 'ACTIVATE_LICENSE',
        licenseKey: rawKey
      });

      if (res && res.success) {
        licenseKeyInput.value = '';
        licenseFormWrap.classList.remove('open');
        showToast('Pro license activated!');
        await refreshState();
      } else {
        setLicenseFeedback((res && res.error) || 'Invalid license key.', 'error');
      }
    } catch {
      setLicenseFeedback('Failed to verify license key.', 'error');
    } finally {
      btnActivateKey.disabled = false;
      btnActivateKey.textContent = 'Activate';
    }
  }

  btnActivateKey.addEventListener('click', handleActivateKey);
  licenseKeyInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleActivateKey();
    }
  });

  // Deactivate license key
  btnDeactivateKey.addEventListener('click', async () => {
    btnDeactivateKey.disabled = true;
    try {
      const res = await chrome.runtime.sendMessage({ type: 'DEACTIVATE_LICENSE' });
      if (res && res.success) {
        showToast('License deactivated');
        await refreshState();
      }
    } catch (err) {
      console.error('[MapsLeads Popup] Deactivate error:', err);
    } finally {
      btnDeactivateKey.disabled = false;
    }
  });

  // Open Google Maps button
  btnOpenMaps.addEventListener('click', async () => {
    await chrome.tabs.create({ url: 'https://www.google.com/maps' });
  });

  // Initial load
  await Promise.all([refreshState(), refreshActiveMapsTab()]);
});
