# Privacy Policy for MapsLeads: Local Business & Email Extractor

**Last updated:** December 1, 2026

**MapsLeads: Local Business & Email Extractor** ("MapsLeads", "we", "our", or "the extension") is committed to protecting your privacy. All lead extraction, website email discovery, and CSV/JSON file generation take place locally within your web browser.

---

## 1. What Data We Collect and Process

MapsLeads does **not** collect, store, or transmit your personal browsing history, Google account credentials, or the business leads you extract to any external server owned by us.

Specifically, the extension processes:
- **User Preferences, Trial Window & Daily Quota Counts (Local Only):** Your filter and toggle settings (`Include Social Media`, `Filter No-Website Leads`, `Deep Subpage Search`, `Minimum Star Rating`), local 30-day trial start/expiration timestamp (`trialInfo`), daily extraction count, and optional license activation status are stored locally on your device using Chrome's `chrome.storage.local` API.
- **Publicly Available Business Listings (Local Only):** When you activate the extension on supported Google Maps domains (e.g. `google.com/maps`, `google.co.uk/maps`, `google.ca/maps`, `google.com.au/maps`, and other supported regional Google Maps domains), the content script reads publicly visible business card information (business name, category, star rating, review count, phone number, address, and website URL) from the active page DOM and allows you to preview, filter, copy emails to clipboard, or export directly to a local CSV or JSON file on your computer.
- **Public Business Websites (Local Processing):** When you click "Extract Emails", the background service worker fetches the publicly listed business websites you collected (using `credentials: 'omit'` and blocking local/private network addresses) to parse public contact email addresses and social media profile links (`Instagram`, `Facebook`, `LinkedIn`, `Twitter/X`). This parsing happens entirely in your browser's memory.
- **Optional Pro License Key Verification:** If you enter a Pro license key, the extension transmits only the license key string and an anonymous random installation identifier (`instanceId`) to our licensing provider (Lemon Squeezy / Gumroad) to verify subscription validity.

---

## 2. How Data Is Stored

All user settings, daily usage counters, license states, and your active session's collected business leads (`sessionLeads`) are stored exclusively on your local device via `chrome.storage.local` so your lead list is preserved if Google Maps reloads. Nothing is synced to `chrome.storage.sync` or uploaded to any remote server.

---

## 3. Data Sharing and Third-Party Services

- We **do not** sell, rent, trade, or transfer your data or extracted leads to any third parties.
- We **do not** use any third-party analytics, tracking scripts, or advertising networks.
- We **do not** use any data for creditworthiness or lending purposes.
- If you activate a paid Pro license key, license verification requests are processed by [Lemon Squeezy](https://www.lemonsqueezy.com/privacy) or [Gumroad](https://gumroad.com/privacy) solely to validate your license key.

---

## 4. Data Retention and Deletion

- **Extracted Leads:** Stored locally in `chrome.storage.local` until you click the **Clear Collected Leads** (trash) icon in the MapsLeads floating dock, remove individual leads from the preview drawer, or uninstall the extension.
- **Settings & Local Storage:** Stored on your device until you change them in the extension popup or uninstall the extension. Uninstalling MapsLeads from Google Chrome immediately and permanently deletes all local extension storage.

---

## 5. Changes to This Privacy Policy

If we update this Privacy Policy, we will post the revised version at this URL and update the "Last updated" date above.

---

## 6. Contact Us

If you have any questions about this Privacy Policy or our privacy practices, please contact us at:
- **Email:** support@mapsleads.app
