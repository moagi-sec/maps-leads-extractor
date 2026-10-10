# MapsLeads: Local Business & Email Extractor — Chrome Web Store Listing

## 1. Title & Short Summary

* **Store Title:** MapsLeads: Local Business & Email Extractor
* **Short Description (Max 132 chars):**
  Extract verified business leads, phone numbers, websites, emails, and social profiles directly from Google Maps into clean CSV.

---

## 2. Detailed Description (for Chrome Web Store)

Supercharge your B2B sales pipeline, recruitment, and local agency outreach with MapsLeads — the fast, privacy-focused lead extraction tool for Google Maps.

Whether you are prospecting dentists, contractors, real estate brokers, digital agencies, or restaurants, MapsLeads extracts verified contact records and enriches them with public emails and social profiles in seconds.

### Key Features

* **One-Click Auto-Scroll & Collection:**
  Automatically scrolls down Google Maps search results to capture dozens or hundreds of listings without manual clicking.

* **Comprehensive Data Extraction:**
  Captures complete business records:
  - Business Name
  - Primary Category & Industry
  - Star Rating & Review Count
  - Phone Number
  - Website Address
  - Full Address & Coordinates
  - Direct Google Maps Link

* **Deep Email & Social Profile Discovery:**
  Our background engine visits the discovered business websites and scans both the homepage and contact pages (/contact, /about) to extract public business email addresses, Instagram handles, LinkedIn company pages, Facebook profiles, and Twitter/X accounts.

* **Clean CSV Export:**
  Instantly exports all collected and enriched leads into a standardized, RFC 4180-compliant CSV file with UTF-8 BOM encoding. Opens seamlessly in Microsoft Excel, Google Sheets, Airtable, HubSpot, and Salesforce.

* **Smart Filtering:**
  Filter out listings lacking a website to ensure only high-intent, reachable leads are gathered.

* **100% Privacy Focused:**
  Your extracted data never touches external servers or third-party databases. All extraction and file exports happen locally in your browser.

---

## 3. How to Use MapsLeads

1. Open Google Maps (maps.google.com) and search for any niche and location (e.g., "Roofers in Austin, TX" or "Bakeries in London").
2. The sleek MapsLeads floating control panel will automatically appear in the bottom-right corner.
3. Click "Auto-Scroll & Collect" to let MapsLeads automatically gather results.
4. Click "Extract Emails" to fetch contact emails and social media profiles from the businesses' websites.
5. Click "Export CSV" to download your ready-to-use lead list.

---

## 4. Search Keywords & Tags

* google maps scraper
* b2b lead generation
* email extractor
* local business leads
* map lead generation
* google maps to csv
* business email finder
* sales prospecting tool
* cold outreach leads

---

## 5. Permissions Justification (For Chrome Reviewers)

| Permission | Type | Justification |
| :--- | :--- | :--- |
| `storage` | permissions | Stores user preferences (toggles for deep search and social scraping) and tracks daily lead extraction quota. |
| `*://*.google.com/maps/*` | host_permissions | Required to inject the floating dock and extract business listing data from Google Maps search results. |
| `*://*.google.co.*/*` | host_permissions | Required for regional Google Maps domains worldwide (e.g. google.co.uk, google.co.jp). |
| `<all_urls>` | host_permissions | Required by background service worker to fetch business websites identified on Google Maps and extract public contact emails & social links. |
