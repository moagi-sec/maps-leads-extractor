/**
 * popup.js - MapsLeads Extension Popup Controller
 * 
 * Manages user settings, plan upgrades (Free vs Pro),
 * daily usage displays, and quick launch triggers.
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
  const btnTogglePro = document.getElementById('btn-toggle-pro');
  const btnProText = document.getElementById('btn-pro-text');
  
  const toggleSocial = document.getElementById('toggle-social');
  const toggleFilterWebsite = document.getElementById('toggle-filter-website');
  const toggleDeepSearch = document.getElementById('toggle-deep-search');

  const btnOpenMaps = document.getElementById('btn-open-maps');
  const btnResetUsage = document.getElementById('btn-reset-usage');
  const toast = document.getElementById('popup-toast');

  let currentPlan = 'free';

  function showToast(msg) {
    if (!toast) return;
    toast.textContent = msg;
    toast.style.display = 'block';
    setTimeout(() => {
      toast.style.display = 'none';
    }, 2200);
  }

  /**
   * Refreshes the popup display from background state
   */
  async function refreshState() {
    try {
      const res = await chrome.runtime.sendMessage({ type: 'GET_STATUS' });
      if (!res || !res.success) return;

      currentPlan = res.userPlan || 'free';
      const count = (res.dailyUsage && res.dailyUsage.count) || 0;
      const limit = res.freeLimit || 25;
      const settings = res.settings || {};

      // Badges & Quota
      if (currentPlan === 'pro') {
        planBadge.textContent = 'PRO';
        planBadge.className = 'badge pro';
        usageVal.textContent = count;
        limitVal.textContent = '∞';
        usageBar.style.width = '100%';
        planNameText.textContent = 'Pro Unlimited';

        // Pro box state
        proBox.classList.add('active-pro');
        proTitle.textContent = 'Pro Unlimited Active';
        proPrice.textContent = 'Active Tier';
        proDesc.textContent = 'You have unlimited business lead scraping, deep email discovery, and full export capabilities enabled.';
        btnProText.textContent = 'Switch to Free Tier';
        btnTogglePro.style.background = '#334155';
        btnTogglePro.style.color = '#f8fafc';
      } else {
        planBadge.textContent = 'FREE';
        planBadge.className = 'badge';
        usageVal.textContent = count;
        limitVal.textContent = limit;
        const pct = Math.min(100, Math.round((count / limit) * 100));
        usageBar.style.width = `${pct}%`;
        planNameText.textContent = 'Free Basic Tier';

        // Pro box state
        proBox.classList.remove('active-pro');
        proTitle.textContent = 'Early Adopter Pro Plan';
        proPrice.textContent = '$19 / month';
        proDesc.textContent = 'Unlock unlimited daily extractions, deep email finding across subpages, and fast social profiles.';
        btnProText.textContent = 'Upgrade to Pro Plan';
        btnTogglePro.style.background = '#10b981';
        btnTogglePro.style.color = '#064e3b';
      }

      // Settings
      toggleSocial.checked = settings.includeSocial !== false;
      toggleFilterWebsite.checked = !!settings.filterNoWebsite;
      toggleDeepSearch.checked = settings.deepSearch !== false;

    } catch (err) {
      console.warn('[MapsLeads Popup] Failed to get state:', err);
    }
  }

  /**
   * Saves settings whenever a switch is toggled
   */
  async function saveSettings() {
    const settings = {
      includeSocial: toggleSocial.checked,
      filterNoWebsite: toggleFilterWebsite.checked,
      deepSearch: toggleDeepSearch.checked
    };

    try {
      await chrome.runtime.sendMessage({
        type: 'SAVE_SETTINGS',
        settings
      });
      showToast('Settings saved');
    } catch (err) {
      console.error('[MapsLeads Popup] Failed to save settings:', err);
    }
  }

  // Toggle listeners
  toggleSocial.addEventListener('change', saveSettings);
  toggleFilterWebsite.addEventListener('change', saveSettings);
  toggleDeepSearch.addEventListener('change', saveSettings);

  // Upgrade / Downgrade Plan Toggle
  btnTogglePro.addEventListener('click', async () => {
    const newPlan = currentPlan === 'free' ? 'pro' : 'free';
    try {
      const res = await chrome.runtime.sendMessage({
        type: 'SET_PLAN',
        plan: newPlan
      });
      if (res && res.success) {
        showToast(newPlan === 'pro' ? 'Pro plan activated!' : 'Switched to Free tier');
        await refreshState();
      }
    } catch (err) {
      console.error('[MapsLeads Popup] Plan change error:', err);
    }
  });

  // Open Google Maps button
  btnOpenMaps.addEventListener('click', () => {
    chrome.tabs.create({ url: 'https://www.google.com/maps' });
  });

  // Reset usage for testing
  btnResetUsage.addEventListener('click', async () => {
    const today = new Date().toISOString().slice(0, 10);
    await chrome.storage.local.set({
      dailyUsage: { date: today, count: 0 }
    });
    showToast('Daily counter reset to 0');
    await refreshState();
  });

  // Initial load
  await refreshState();
});
