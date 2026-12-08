# Chrome Web Store Listing — MapsLeads: Local Business & Email Extractor

> Last Updated: 2026-12-01

## Store Listing

**Extension Name** [REQUIRED]
MapsLeads: Local Business & Email Extractor

**Short Description** [REQUIRED]
Extract verified business leads, phones, websites, emails, and social profiles directly from Google Maps into CSV.

**Detailed Description** [REQUIRED]
MapsLeads is a local business prospecting and lead generation tool for Google Maps.

Extract complete business contact profiles, find verified public email addresses, discover social media links, and export structured CSV files ready for cold email outreach and CRM import.

KEY FEATURES
- Automated Results Collection: Automatically scrolls through Google Maps search results to gather business cards.
- Complete Contact Details: Captures business name, category, phone number, star rating, review count, address, and website URL.
- Deep Email & Social Profile Discovery: Visits discovered websites in the background to extract public business emails, LinkedIn company links, Instagram profiles, Facebook pages, and Twitter/X handles.
- One-Click Clean Export: Exports formula-safe RFC 4180 UTF-8 CSV and JSON files (named after your Maps search query) formatted for Google Sheets, Microsoft Excel, HubSpot, and Salesforce, plus one-click Copy Emails to clipboard.
- Smart Filtering & Lead Preview: Preview collected leads right inside the floating dock, search/remove individual leads, ignore listings without websites, or filter by minimum star rating and email availability.
- Faster, Smarter Email Crawler: Runs concurrent website enrichment with a Stop/Cancel control, discovers homepage contact/about links in multiple languages, decodes Cloudflare-obfuscated emails, and ranks primary business emails automatically.
- Local & Private: Runs entirely in your browser with local session persistence across reloads. No third-party data tracking, no external scrapers, and no selling of your prospecting data.

PLANS & QUOTAS
- 30-Day Free Pro Trial: Every new installation automatically includes 30 days of unlimited daily website email & social profile extractions — no account or credit card required.
- Free Tier (After Trial): 25 enriched website email extractions per day + unlimited Google Maps business card scraping & CSV/JSON exports.
- Pro License Key (Optional): Enter a Pro license key anytime to keep unlimited daily extractions.

HOW TO USE
1. Open Google Maps (maps.google.com) and search for any category and city.
2. Use the floating MapsLeads dock to click "Auto-Scroll & Collect".
3. Click "Extract Emails" to search discovered business websites for public emails and social profiles.
4. Click "Export CSV" to download your spreadsheet.

PERMISSIONS & PRIVACY
- Storage: Stores local extraction counts, your user preferences, and optional Pro license status.
- Maps Host Permissions: Scrapes business cards directly from the Google Maps page DOM.
- Web Access: Fetches public business websites to extract contact emails and social media links, and verifies optional Pro license keys.
- No personal data or user browsing history is ever transmitted off your device.

SUPPORT & INQUIRIES
For feedback, bug reports, and feature requests, contact support@mapsleads.app or open an issue on the project repository.

**Category** [REQUIRED]
Productivity

**Single Purpose** [REQUIRED]
Extracts local business listings from Google Maps search results and enriches them with public emails and social links for CSV export.

**Primary Language** [REQUIRED]
English

## Graphics & Assets

| Asset | Dimensions | Status | Filename |
|---|---|---|---|
| Store Icon [REQUIRED] | 128×128 PNG | ✅ Ready | `icons/icon128.png` |
| Screenshot 1 [REQUIRED] | 1280×800 | ✅ Ready | `screenshots/screenshot1_extraction.png` |
| Screenshot 2 [RECOMMENDED] | 1280×800 | ✅ Ready | `screenshots/screenshot2_email_finder.png` |
| Screenshot 3 [RECOMMENDED] | 1280×800 | ✅ Ready | `screenshots/screenshot3_export_csv.png` |
| Small Promo Tile [RECOMMENDED] | 440×280 | ✅ Ready | `screenshots/promo_small_440x280.png` |
| Marquee Promo Tile | 1400×560 | ✅ Ready | `screenshots/promo_marquee_1400x560.png` |

### Screenshot Notes
- Screenshot 1: Shows Google Maps search interface with the MapsLeads floating control dock actively collecting leads with live counters.
- Screenshot 2: Visualizes the deep email and social media profile crawler pipeline and enriched business card preview.
- Screenshot 3: Displays the clean exported spreadsheet table ready for sales outreach and CRM import.

## Permissions Justification

| Permission | Type | Justification |
|---|---|---|
| `storage` | permissions | Saves user preferences (social link toggles, website and minimum star rating filters), preserves the current local session lead list across page reloads until cleared, tracks daily lead extraction quota, and stores optional Pro license activation state. |
| `https://*/*` & `http://*/*` | host_permissions | Allows the background service worker to fetch public business websites discovered on Google Maps to parse public contact emails and social media profiles, synchronizes extension state across all 13 supported regional Google Maps domains, and verifies optional Pro license keys (strictly HTTP/HTTPS — no `file://` or local network access). |

## Privacy & Data Use

### Data Collection

**Does the extension collect user data?** No

| Data Type | Collected? | Transmitted Off-Device? | Purpose | Shared with Third Parties? |
|---|---|---|---|---|
| Personally identifiable info | No | No | N/A | No |
| Health info | No | No | N/A | No |
| Financial info | No | No | N/A | No |
| Authentication info | No | Only optional Pro license key during activation | Validates Pro subscription status with Lemon Squeezy / Gumroad licensing API | No |
| Personal communications | No | No | N/A | No |
| Location | No | No | N/A | No |
| Web history | No | No | N/A | No |
| User activity | No | No | N/A | No |
| Website content | No | No | N/A | No |

### Data Use Certification
- [x] Data is NOT sold to third parties
- [x] Data is NOT used for purposes unrelated to the extension's core functionality
- [x] Data is NOT used for creditworthiness or lending purposes

## Privacy Policy

**Privacy Policy URL**
`https://herejust4now.github.io/maps-leads-extractor/privacy.html`

Summary: MapsLeads processes all business extraction, web crawling, and CSV exports locally inside the user's browser. No scraped contact information or user browsing history is transmitted to external servers. If a user chooses to activate a Pro license key, only the license key and a random anonymous installation ID are sent to the licensing API (Lemon Squeezy) for verification.

## Distribution

**Visibility**: Public
**Regions**: All regions
**Pricing**: Free with 30-day Pro trial (unlimited email extractions for 30 days on install; 25/day Free tier afterward, or optional Pro license key)

## Developer / Reviewer Test Credentials

For Chrome Web Store Reviewers or local testing, enter any of the following test license keys in the extension popup or floating dock to unlock **Pro Unlimited** mode:
- `PRO-TEST-DEV`
- `PRO-EARLY-ACCESS`
- `MAPSLEADS-PRO-2026`

## Developer Info

**Publisher Name**: MapsLeads
**Contact Email**: support@mapsleads.app
**Support URL**: https://github.com/herejust4now/maps-leads-extractor/issues
**Homepage URL**: https://github.com/herejust4now/maps-leads-extractor

## Version History

| Version | Date | Changes | Status |
|---|---|---|---|
| 1.1.1 | 2026-12-01 | Enabled automatic 30-day free Pro trial for all installations (no credit card or external checkout required), live trial countdown badges in toolbar/popup/HUD, graceful transition to 25/day Free tier after trial, and security/concurrency hardening. | Ready for Upload |
| 1.1.0 | 2026-12-01 | Bug fixes (toast clipping, cross-tab sync across all 13 regional Maps domains, leaf-row card parsing, Twitter deep-search merge, unreachable-site quota guard, CSV formula injection protection, modal Early-Access label) + concurrent email crawler with Cancel, Cloudflare email decoding, homepage contact-link discovery, in-HUD lead preview & rating/email filters, JSON export, Copy Emails, session persistence, and live popup tab controls. | Superseded |
| 1.0.0 | 2026-11-03 | Initial production release: auto-scrolling, email discovery, CSV export, and Pro license key verification (Lemon Squeezy / Gumroad / reviewer test keys). | Superseded |
