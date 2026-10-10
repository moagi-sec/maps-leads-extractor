# Chrome Web Store Listing — MapsLeads: Local Business & Email Extractor

> Last Updated: 2026-10-08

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
- One-Click Clean CSV Export: Exports properly escaped UTF-8 CSV files formatted for Google Sheets, Microsoft Excel, HubSpot, and Salesforce.
- Smart Filtering: Ignore listings without websites or filter by rating to focus exclusively on high-value targets.
- Local & Private: Runs entirely on your browser. No third-party data tracking, no external scrapers, and no selling of your prospecting data.

HOW TO USE
1. Open Google Maps (maps.google.com) and search for any category and city.
2. Use the floating MapsLeads dock to click "Auto-Scroll & Collect".
3. Click "Extract Emails" to search discovered business websites for public emails and social profiles.
4. Click "Export CSV" to download your spreadsheet.

PERMISSIONS & PRIVACY
- Storage: Stores local extraction counts and your user preferences.
- Maps Host Permissions: Scrapes business cards directly from the Google Maps page DOM.
- Web Access: Fetches public business websites to extract contact emails and social media links.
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
| Small Promo Tile [RECOMMENDED] | 440×280 | ⬜ Not created | |
| Marquee Promo Tile | 1400×560 | ⬜ Not created | |

### Screenshot Notes
- Screenshot 1: Shows Google Maps search interface with the MapsLeads floating control dock actively collecting leads with live counters.
- Screenshot 2: Visualizes the deep email and social media profile crawler pipeline and enriched business card preview.
- Screenshot 3: Displays the clean exported spreadsheet table ready for sales outreach and CRM import.

## Permissions Justification

| Permission | Type | Justification |
|---|---|---|
| `storage` | permissions | Saves user preferences (social link toggles, website filters) and tracks daily lead extraction quota. |
| `*://*.google.com/maps/*` | host_permissions | Injects content script and extracts business card details from Google Maps search feeds. |
| `*://*.google.co.*/*` | host_permissions | Allows lead extraction across country-specific Google Maps domains (e.g. google.co.uk). |
| `<all_urls>` | host_permissions | Allows background service worker to fetch public business websites discovered on Maps to parse contact emails and social media profiles. |

## Privacy & Data Use

### Data Collection

**Does the extension collect user data?** No

| Data Type | Collected? | Transmitted Off-Device? | Purpose | Shared with Third Parties? |
|---|---|---|---|---|
| Personally identifiable info | No | No | N/A | No |
| Health info | No | No | N/A | No |
| Financial info | No | No | N/A | No |
| Authentication info | No | No | N/A | No |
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
`https://mapsleads.app/privacy`

Summary: MapsLeads processes all business extraction, web crawling, and CSV exports locally inside the user's browser. No scraped contact information or user credentials are transmitted to external servers.

## Distribution

**Visibility**: Public
**Regions**: All regions
**Pricing**: Free

## Developer Info

**Publisher Name**: MapsLeads
**Contact Email**: support@mapsleads.app
**Support URL**: https://github.com/mapsleads/support
**Homepage URL**: https://mapsleads.app

## Version History

| Version | Date | Changes | Status |
|---|---|---|---|
| 1.0.0 | 2026-10-08 | Initial production release: auto-scrolling, email discovery, and CSV export. | Draft |
