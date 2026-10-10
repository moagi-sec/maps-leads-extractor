# MapsLeads: Local Business & Email Extractor

> A high-performance Chrome Extension (Manifest V3) that extracts verified business leads, phone numbers, websites, emails, and social media profiles directly from Google Maps into CSV.

---

## 🚀 Features

- **Automated Google Maps Scrolling**: Injects a sleek floating SaaS dock at the bottom of Google Maps to automate feed scrolling (`div[role="feed"]`).
- **Complete Business Profile Extraction**: Captures Business Name, Category, Star Rating, Review Count, Phone Number, Website URL, Full Address, and Google Maps URL.
- **Deep Website Email & Social Enrichment**: Background service worker crawls discovered business websites and subpages (`/contact`, `/about`) to extract public emails, Instagram, LinkedIn, and Facebook profiles.
- **Clean RFC 4180 CSV Export**: Standard UTF-8 BOM formatted CSV ready for Microsoft Excel, Google Sheets, Salesforce, and HubSpot.
- **Quota & Tier System**: Tracks daily usage in Chrome Storage (Free tier: 25/day; Pro tier: Unlimited) with live badge counters.
- **Developer & Automation Tools**:
  - `generate_icons.py`: Pure Python PNG generator for 16×16, 48×48, and 128×128 emerald icons.
  - `build_screenshots.py`: Headless Chrome screenshot renderer generating 1280×800 marketing screenshots.
  - `package.py`: Automated extension packager creating clean distribution ZIP archives in `dist/`.

---

## 📦 Installation & Unpacked Testing

1. Open Google Chrome and navigate to `chrome://extensions/`.
2. Enable **Developer mode** in the top-right corner.
3. Click **Load unpacked** and select this directory (`/Users/moagi/Tools/maps-leads-extractor`).
4. Navigate to [Google Maps](https://www.google.com/maps) and search for any query (e.g. `Roofers in Austin, TX`).
5. Use the floating control dock to auto-scroll, enrich emails, and export your CSV!

---

## 🛠️ Build & Packaging Commands

- **Regenerate Extension Icons:**
  ```bash
  python3 generate_icons.py
  ```

- **Generate Chrome Web Store Screenshots (1280×800):**
  ```bash
  python3 build_screenshots.py
  ```

- **Package Extension for Store Submission:**
  ```bash
  python3 package.py
  ```

---

## 📄 License

MIT License. Designed and engineered for production deployment.
