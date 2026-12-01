#!/usr/bin/env python3
"""
build_screenshots.py - Chrome Web Store Marketing Asset Generator
Renders pixel-perfect 1280x800 screenshots plus 440x280 Small Promo Tile
and 1400x560 Marquee Promo Tile using headless Google Chrome.
"""

import os
import sys
import shutil
import subprocess
import tempfile

SCREENSHOT_WIDTH = 1280
SCREENSHOT_HEIGHT = 800
SMALL_PROMO_WIDTH = 440
SMALL_PROMO_HEIGHT = 280
MARQUEE_PROMO_WIDTH = 1400
MARQUEE_PROMO_HEIGHT = 560

PIN_SVG = (
    '<svg viewBox="0 0 24 24" fill="currentColor" style="width:100%;height:100%;">'
    '<path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5'
    'c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>'
)


def find_chrome_binary():
    """Locates Google Chrome or Chromium executable on the host machine."""
    candidates = [
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/Applications/Chromium.app/Contents/MacOS/Chromium",
        shutil.which("google-chrome"),
        shutil.which("chromium"),
        shutil.which("google-chrome-stable"),
        shutil.which("chrome")
    ]
    for c in candidates:
        if c and os.path.exists(c):
            return c
    return None


def create_html_template(title, subtitle, badge_text, visual_html):
    """Generates an elegant, high-contrast 1280x800 SaaS presentation slide."""
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <style>
    * {{ box-sizing: border-box; margin: 0; padding: 0; }}
    body {{
      width: {SCREENSHOT_WIDTH}px;
      height: {SCREENSHOT_HEIGHT}px;
      background: radial-gradient(circle at 50% 20%, #0f172a 0%, #020617 100%);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #f8fafc;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 36px 56px;
    }}
    .header {{
      text-align: center;
      margin-bottom: 24px;
    }}
    .badge {{
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: rgba(16, 185, 129, 0.15);
      border: 1px solid rgba(16, 185, 129, 0.4);
      color: #34d399;
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      padding: 5px 14px;
      border-radius: 999px;
      margin-bottom: 10px;
    }}
    .title {{
      font-size: 38px;
      font-weight: 800;
      letter-spacing: -0.03em;
      color: #ffffff;
      margin-bottom: 8px;
    }}
    .title span {{
      background: linear-gradient(135deg, #34d399 0%, #10b981 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
    }}
    .subtitle {{
      font-size: 16px;
      color: #94a3b8;
      max-width: 780px;
      line-height: 1.4;
    }}
    .canvas {{
      flex: 1;
      width: 100%;
      max-width: 1160px;
      background: rgba(15, 23, 42, 0.85);
      border: 1px solid rgba(51, 65, 85, 0.7);
      border-radius: 18px;
      box-shadow: 0 25px 60px -15px rgba(0, 0, 0, 0.7), 0 0 2px 1px rgba(255, 255, 255, 0.06);
      display: flex;
      overflow: hidden;
      position: relative;
    }}
  </style>
</head>
<body>
  <div class="header">
    <div class="badge">{badge_text}</div>
    <h1 class="title">{title}</h1>
    <p class="subtitle">{subtitle}</p>
  </div>
  <div class="canvas">
    {visual_html}
  </div>
</body>
</html>"""


def get_slide_1():
    visual = f"""
    <div style="display:flex; width:100%; height:100%; background:#0b1120;">
      <!-- Mock Google Maps Sidebar -->
      <div style="width: 370px; height: 100%; border-right: 1px solid #1e293b; background: #0f172a; padding: 18px; display: flex; flex-direction: column; gap: 11px;">
        <div style="background: #1e293b; padding: 10px 14px; border-radius: 8px; font-size: 13px; color: #cbd5e1; display:flex; justify-content:space-between; align-items:center;">
          <span>Dentists in Austin, TX</span>
          <span style="font-size: 11px; color:#10b981; font-weight:700;">42 Results</span>
        </div>

        <div style="background: rgba(30, 41, 59, 0.75); border: 1px solid #334155; border-radius: 10px; padding: 13px;">
          <div style="font-weight: 700; font-size: 14px; color:#f8fafc;">Austin Dental Care Center</div>
          <div style="font-size: 12px; color: #fbbf24; margin-top: 2px;">★ 4.9 (248) · Dental Clinic</div>
          <div style="font-size: 12px; color: #94a3b8; margin-top: 4px;">4500 S Congress Ave, Austin, TX</div>
          <div style="font-size: 12px; color: #34d399; margin-top: 4px;">austindentalcare.com · (512) 555-0192</div>
        </div>

        <div style="background: rgba(30, 41, 59, 0.75); border: 1px solid #334155; border-radius: 10px; padding: 13px;">
          <div style="font-weight: 700; font-size: 14px; color:#f8fafc;">Capital City Family Dentistry</div>
          <div style="font-size: 12px; color: #fbbf24; margin-top: 2px;">★ 4.8 (189) · Cosmetic Dentist</div>
          <div style="font-size: 12px; color: #94a3b8; margin-top: 4px;">1200 W 6th St, Austin, TX</div>
          <div style="font-size: 12px; color: #34d399; margin-top: 4px;">capitalcitydentistry.org · (512) 555-0144</div>
        </div>

        <div style="background: rgba(30, 41, 59, 0.45); border: 1px solid #1e293b; border-radius: 10px; padding: 13px;">
          <div style="font-weight: 700; font-size: 14px; color:#f8fafc;">Lone Star Smile Studio</div>
          <div style="font-size: 12px; color: #fbbf24; margin-top: 2px;">★ 5.0 (72) · Orthodontist</div>
          <div style="font-size: 12px; color: #94a3b8; margin-top: 4px;">2104 S 1st St, Austin, TX</div>
        </div>
      </div>

      <!-- Mock Map View + v1.1 Floating HUD Dock with Preview Drawer -->
      <div style="flex:1; position:relative; background: radial-gradient(circle at 60% 35%, #1e293b 0%, #090d16 100%); display:flex; align-items:flex-end; justify-content:flex-end; padding: 24px 28px;">
        <div style="position:absolute; top: 44px; left: 60px; background:#ef4444; color:#fff; padding:4px 10px; border-radius:14px; font-size:12px; font-weight:700; box-shadow:0 4px 12px rgba(239,68,68,0.4);">Austin Dental Care</div>
        <div style="position:absolute; top: 120px; left: 170px; background:#ef4444; color:#fff; padding:4px 10px; border-radius:14px; font-size:12px; font-weight:700; box-shadow:0 4px 12px rgba(239,68,68,0.4);">Capital Dentistry</div>
        <div style="position:absolute; top: 190px; left: 70px; background:#ef4444; color:#fff; padding:4px 10px; border-radius:14px; font-size:12px; font-weight:700;">Lone Star Smile</div>

        <!-- Floating Dock -->
        <div style="width: 470px; background: rgba(15, 23, 42, 0.96); border: 1px solid rgba(52, 211, 153, 0.45); border-radius: 16px; overflow: hidden; box-shadow: 0 22px 46px rgba(0,0,0,0.65); z-index: 10;">
          <div style="padding: 11px 16px; background: rgba(30,41,59,0.55); border-bottom: 1px solid rgba(51,65,85,0.5); display:flex; justify-content:space-between; align-items:center;">
            <div style="display:flex; align-items:center; gap:8px;">
              <div style="width:18px; height:18px; color:#10b981;">{PIN_SVG}</div>
              <span style="font-weight:700; font-size:14px; color:#fff;">MapsLeads</span>
              <span style="background:rgba(16,185,129,0.22); color:#6ee7b7; border:1px solid rgba(52,211,153,0.45); font-size:10px; font-weight:700; padding:2px 7px; border-radius:4px;">PRO</span>
            </div>
            <span style="font-size:11px; color:#34d399; font-weight:600;">● Live Preview &amp; Filters</span>
          </div>

          <div style="padding: 14px 16px; display:flex; flex-direction:column; gap:11px;">
            <div style="display:grid; grid-template-columns: repeat(3, 1fr); gap: 8px;">
              <div style="background:rgba(30,41,59,0.55); border:1px solid rgba(51,65,85,0.5); padding:8px 10px; border-radius:8px;">
                <div style="font-size:10.5px; color:#94a3b8;">Leads</div>
                <div style="font-size:20px; font-weight:800; color:#fff;">42</div>
              </div>
              <div style="background:rgba(30,41,59,0.55); border:1px solid rgba(51,65,85,0.5); padding:8px 10px; border-radius:8px;">
                <div style="font-size:10.5px; color:#94a3b8;">Websites</div>
                <div style="font-size:20px; font-weight:800; color:#38bdf8;">37</div>
              </div>
              <div style="background:rgba(30,41,59,0.55); border:1px solid rgba(51,65,85,0.5); padding:8px 10px; border-radius:8px;">
                <div style="font-size:10.5px; color:#94a3b8;">Emails</div>
                <div style="font-size:20px; font-weight:800; color:#34d399;">31</div>
              </div>
            </div>

            <!-- Inline Lead Preview & Filter Drawer -->
            <div style="background:rgba(15,23,42,0.7); border:1px solid rgba(51,65,85,0.65); border-radius:10px; padding:8px; display:flex; flex-direction:column; gap:6px;">
              <div style="display:flex; gap:6px;">
                <div style="flex:1; background:#1e293b; border:1px solid #334155; border-radius:6px; padding:4px 8px; font-size:11px; color:#94a3b8;">Search leads...</div>
                <div style="background:#1e293b; border:1px solid #10b981; border-radius:6px; padding:4px 8px; font-size:11px; color:#f8fafc; font-weight:600;">4.5+ ★</div>
                <div style="background:rgba(16,185,129,0.2); border:1px solid #10b981; border-radius:6px; padding:4px 8px; font-size:11px; color:#34d399; font-weight:700;">Email</div>
              </div>
              <div style="display:flex; justify-content:space-between; align-items:center; background:rgba(30,41,59,0.6); padding:6px 8px; border-radius:7px;">
                <div>
                  <div style="font-size:11.5px; font-weight:600; color:#f8fafc;">Austin Dental Care Center</div>
                  <div style="font-size:10px; color:#94a3b8;">★ 4.9 · Dental Clinic · contact@austindentalcare.com</div>
                </div>
                <span style="background:rgba(16,185,129,0.2); color:#34d399; border:1px solid rgba(16,185,129,0.4); font-size:9px; font-weight:700; padding:2px 6px; border-radius:4px;">EMAIL</span>
              </div>
              <div style="display:flex; justify-content:space-between; align-items:center; background:rgba(30,41,59,0.6); padding:6px 8px; border-radius:7px;">
                <div>
                  <div style="font-size:11.5px; font-weight:600; color:#f8fafc;">Capital City Family Dentistry</div>
                  <div style="font-size:10px; color:#94a3b8;">★ 4.8 · Cosmetic Dentist · info@capitaldentistry.org</div>
                </div>
                <span style="background:rgba(16,185,129,0.2); color:#34d399; border:1px solid rgba(16,185,129,0.4); font-size:9px; font-weight:700; padding:2px 6px; border-radius:4px;">EMAIL</span>
              </div>
            </div>

            <div style="display:grid; grid-template-columns: 1fr 1fr; gap:8px;">
              <div style="background:#10b981; color:#064e3b; padding:8px; border-radius:8px; text-align:center; font-weight:700; font-size:12px;">▶ Auto-Scroll &amp; Collect</div>
              <div style="background:rgba(51,65,85,0.65); border:1px solid #475569; color:#f8fafc; padding:8px; border-radius:8px; text-align:center; font-weight:700; font-size:12px;">✉ Extract Emails</div>
              <div style="grid-column: span 2; background:rgba(16,185,129,0.14); border:1px solid rgba(16,185,129,0.35); color:#34d399; padding:8px; border-radius:8px; text-align:center; font-weight:700; font-size:12px;">⬇ Export CSV (42)</div>
              <div style="background:rgba(30,41,59,0.75); border:1px solid #334155; color:#cbd5e1; padding:6px; border-radius:7px; text-align:center; font-weight:600; font-size:11px;">Copy Emails (31)</div>
              <div style="background:rgba(30,41,59,0.75); border:1px solid #334155; color:#cbd5e1; padding:6px; border-radius:7px; text-align:center; font-weight:600; font-size:11px;">Export JSON</div>
            </div>
          </div>
        </div>
      </div>
    </div>
    """
    return create_html_template(
        "Automated <span>Google Maps</span> Lead Scraper",
        "Auto-scroll results, filter by star rating or email, preview leads in-dock, and persist sessions across reloads.",
        "Feature 1 · Auto-Scroll, Preview & Smart Filters",
        visual
    )


def get_slide_2():
    visual = """
    <div style="display:flex; width:100%; height:100%; background:#0f172a; padding: 28px; gap: 24px; align-items:center;">
      <div style="flex:1; display:flex; flex-direction:column; gap: 14px;">
        <div style="background:#1e293b; border: 1px solid #334155; border-radius:12px; padding:17px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
            <span style="font-size:12px; color:#38bdf8; font-weight:700;">1. CONCURRENT BACKGROUND FETCHER</span>
            <span style="color:#10b981; font-size:12px; font-weight:600;">3× Parallel · Cancelable</span>
          </div>
          <div style="font-size:14px; font-weight:600; color:#fff;">https://austindentalcare.com</div>
          <div style="font-size:12px; color:#94a3b8; margin-top:4px;">Skips unreachable sites without burning quota and validates HTML content types automatically.</div>
        </div>

        <div style="background:#1e293b; border: 1px solid #334155; border-radius:12px; padding:17px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
            <span style="font-size:12px; color:#a855f7; font-weight:700;">2. SMART SUBPAGE &amp; CLOUDFLARE DECODER</span>
            <span style="color:#10b981; font-size:12px; font-weight:600;">✓ Multi-Language</span>
          </div>
          <div style="font-size:13px; color:#cbd5e1; font-family:monospace;">/get-in-touch · /contact-us · data-cfemail</div>
          <div style="font-size:12px; color:#94a3b8; margin-top:4px;">Discovers real homepage contact links, decodes Cloudflare-protected emails, and ranks business-domain addresses first.</div>
        </div>

        <div style="background: rgba(16, 185, 129, 0.1); border: 1px solid rgba(16, 185, 129, 0.4); border-radius:12px; padding:17px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
            <span style="font-size:12px; color:#34d399; font-weight:700;">3. VERIFIED PRIMARY EMAIL &amp; SOCIALS</span>
            <span style="background:#10b981; color:#064e3b; font-size:10px; font-weight:800; padding:2px 8px; border-radius:4px;">RANKED #1</span>
          </div>
          <div style="font-size:15px; font-weight:700; color:#34d399;">contact@austindentalcare.com</div>
          <div style="font-size:12px; color:#cbd5e1; margin-top:6px; display:flex; gap:14px;">
            <span>IG: @austindental</span>
            <span>LI: austin-dental</span>
            <span>FB: austindentalcare</span>
            <span>X: @austindental</span>
          </div>
        </div>
      </div>

      <div style="width: 440px; background:#1e293b; border: 1px solid #475569; border-radius:16px; padding:24px; box-shadow: 0 16px 36px rgba(0,0,0,0.5);">
        <div style="font-size:11px; color:#94a3b8; text-transform:uppercase; letter-spacing:0.05em; font-weight:700;">Enriched Business Record</div>
        <div style="font-size:20px; font-weight:800; color:#fff; margin-top:4px;">Austin Dental Care Center</div>
        <div style="margin-top:16px; display:flex; flex-direction:column; gap:10px; font-size:13px;">
          <div style="display:flex; justify-content:space-between; border-bottom:1px solid #334155; padding-bottom:6px;">
            <span style="color:#94a3b8;">Primary Email</span>
            <span style="color:#34d399; font-weight:600;">contact@austindentalcare.com</span>
          </div>
          <div style="display:flex; justify-content:space-between; border-bottom:1px solid #334155; padding-bottom:6px;">
            <span style="color:#94a3b8;">Direct Phone</span>
            <span style="color:#fff;">(512) 555-0192</span>
          </div>
          <div style="display:flex; justify-content:space-between; border-bottom:1px solid #334155; padding-bottom:6px;">
            <span style="color:#94a3b8;">Rating</span>
            <span style="color:#fbbf24;">4.9 ★ (248 reviews)</span>
          </div>
          <div style="display:flex; justify-content:space-between; border-bottom:1px solid #334155; padding-bottom:6px;">
            <span style="color:#94a3b8;">Instagram</span>
            <span style="color:#38bdf8;">@austindental</span>
          </div>
          <div style="display:flex; justify-content:space-between; border-bottom:1px solid #334155; padding-bottom:6px;">
            <span style="color:#94a3b8;">LinkedIn</span>
            <span style="color:#38bdf8;">/company/austin-dental</span>
          </div>
          <div style="display:flex; justify-content:space-between; padding-bottom:4px;">
            <span style="color:#94a3b8;">Twitter / X</span>
            <span style="color:#38bdf8;">@austindental</span>
          </div>
        </div>
      </div>
    </div>
    """
    return create_html_template(
        "Smarter, Faster <span>Email &amp; Social</span> Crawler",
        "Concurrent website enrichment with Cloudflare email decoding, contact-page discovery, and primary email ranking.",
        "Feature 2 · Deep Contact Enrichment",
        visual
    )


def get_slide_3():
    visual = """
    <div style="display:flex; flex-direction:column; width:100%; height:100%; background:#0b1120; padding:24px;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
        <div style="display:flex; align-items:center; gap:10px;">
          <div style="background:#10b981; color:#064e3b; font-weight:900; font-size:12px; padding:4px 10px; border-radius:6px;">CSV / JSON</div>
          <span style="font-weight:700; font-size:15px; color:#fff;">maps-leads-dentists-austin-2026-12-01.csv</span>
          <span style="color:#94a3b8; font-size:12px;">(UTF-8 BOM · Formula-Safe)</span>
        </div>
        <div style="display:flex; gap:8px;">
          <div style="background:rgba(16,185,129,0.15); border:1px solid rgba(16,185,129,0.35); color:#34d399; font-size:12px; font-weight:600; padding:4px 12px; border-radius:6px;">
            One-Click Copy Emails
          </div>
          <div style="background:rgba(56, 189, 248, 0.15); border:1px solid rgba(56,189,248,0.3); color:#38bdf8; font-size:12px; font-weight:600; padding:4px 12px; border-radius:6px;">
            HubSpot &amp; Sheets Ready
          </div>
        </div>
      </div>

      <div style="flex:1; background:#0f172a; border:1px solid #334155; border-radius:10px; overflow:hidden;">
        <table style="width:100%; border-collapse:collapse; font-size:12px; text-align:left;">
          <thead>
            <tr style="background:#1e293b; color:#94a3b8; border-bottom:1px solid #334155;">
              <th style="padding:10px 14px;">Business Name</th>
              <th style="padding:10px 14px;">Category</th>
              <th style="padding:10px 14px;">Rating</th>
              <th style="padding:10px 14px;">Phone</th>
              <th style="padding:10px 14px;">Primary Email</th>
              <th style="padding:10px 14px;">Website</th>
              <th style="padding:10px 14px;">Socials</th>
            </tr>
          </thead>
          <tbody>
            <tr style="border-bottom:1px solid #1e293b; color:#f8fafc;">
              <td style="padding:10px 14px; font-weight:600;">Austin Dental Care</td>
              <td style="padding:10px 14px; color:#cbd5e1;">Dental Clinic</td>
              <td style="padding:10px 14px; color:#fbbf24;">4.9 (248)</td>
              <td style="padding:10px 14px;">(512) 555-0192</td>
              <td style="padding:10px 14px; color:#34d399; font-weight:600;">contact@austindentalcare.com</td>
              <td style="padding:10px 14px; color:#38bdf8;">austindentalcare.com</td>
              <td style="padding:10px 14px; color:#94a3b8;">IG · LI · X</td>
            </tr>
            <tr style="border-bottom:1px solid #1e293b; color:#f8fafc;">
              <td style="padding:10px 14px; font-weight:600;">Capital Family Dentistry</td>
              <td style="padding:10px 14px; color:#cbd5e1;">Dentist</td>
              <td style="padding:10px 14px; color:#fbbf24;">4.8 (189)</td>
              <td style="padding:10px 14px;">(512) 555-0144</td>
              <td style="padding:10px 14px; color:#34d399; font-weight:600;">info@capitaldentistry.org</td>
              <td style="padding:10px 14px; color:#38bdf8;">capitaldentistry.org</td>
              <td style="padding:10px 14px; color:#94a3b8;">IG · FB</td>
            </tr>
            <tr style="border-bottom:1px solid #1e293b; color:#f8fafc;">
              <td style="padding:10px 14px; font-weight:600;">Lone Star Smile Studio</td>
              <td style="padding:10px 14px; color:#cbd5e1;">Cosmetic Dentist</td>
              <td style="padding:10px 14px; color:#fbbf24;">5.0 (72)</td>
              <td style="padding:10px 14px;">(512) 555-0211</td>
              <td style="padding:10px 14px; color:#34d399; font-weight:600;">hello@lonestarsmile.com</td>
              <td style="padding:10px 14px; color:#38bdf8;">lonestarsmile.com</td>
              <td style="padding:10px 14px; color:#94a3b8;">IG · LI · FB</td>
            </tr>
            <tr style="border-bottom:1px solid #1e293b; color:#f8fafc;">
              <td style="padding:10px 14px; font-weight:600;">Hill Country Pediatrics</td>
              <td style="padding:10px 14px; color:#cbd5e1;">Pediatric Care</td>
              <td style="padding:10px 14px; color:#fbbf24;">4.7 (110)</td>
              <td style="padding:10px 14px;">(512) 555-0388</td>
              <td style="padding:10px 14px; color:#34d399; font-weight:600;">care@hillcountrypeds.org</td>
              <td style="padding:10px 14px; color:#38bdf8;">hillcountrypeds.org</td>
              <td style="padding:10px 14px; color:#94a3b8;">FB · LI</td>
            </tr>
            <tr style="color:#f8fafc;">
              <td style="padding:10px 14px; font-weight:600;">Zilker Wellness Dental</td>
              <td style="padding:10px 14px; color:#cbd5e1;">Dental Clinic</td>
              <td style="padding:10px 14px; color:#fbbf24;">4.9 (134)</td>
              <td style="padding:10px 14px;">(512) 555-0722</td>
              <td style="padding:10px 14px; color:#34d399; font-weight:600;">appointments@zilkerdental.com</td>
              <td style="padding:10px 14px; color:#38bdf8;">zilkerdental.com</td>
              <td style="padding:10px 14px; color:#94a3b8;">IG · X</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
    """
    return create_html_template(
        "One-Click <span>CSV, JSON &amp; Email</span> Export",
        "Export query-named, formula-safe CSV or JSON files, or copy every discovered email to your clipboard in one click.",
        "Feature 3 · Export & CRM Ready",
        visual
    )


def get_small_promo_tile():
    """Generates a 440x280 Chrome Web Store Small Promo Tile."""
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <style>
    * {{ box-sizing: border-box; margin: 0; padding: 0; }}
    body {{
      width: {SMALL_PROMO_WIDTH}px;
      height: {SMALL_PROMO_HEIGHT}px;
      background: radial-gradient(circle at 80% 15%, rgba(16, 185, 129, 0.28) 0%, #0f172a 55%, #020617 100%);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #f8fafc;
      overflow: hidden;
      padding: 26px 28px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      position: relative;
    }}
    .brand-row {{
      display: flex;
      align-items: center;
      gap: 12px;
    }}
    .icon-box {{
      width: 42px;
      height: 42px;
      border-radius: 11px;
      background: linear-gradient(135deg, #34d399, #059669);
      color: #022c22;
      padding: 8px;
      box-shadow: 0 6px 18px rgba(16, 185, 129, 0.4);
      flex-shrink: 0;
    }}
    .brand-name {{
      font-size: 24px;
      font-weight: 800;
      letter-spacing: -0.03em;
      color: #ffffff;
    }}
    .headline {{
      font-size: 22px;
      font-weight: 800;
      line-height: 1.2;
      letter-spacing: -0.02em;
      color: #f8fafc;
    }}
    .headline span {{
      color: #34d399;
    }}
    .pills {{
      display: flex;
      gap: 8px;
    }}
    .pill {{
      background: rgba(30, 41, 59, 0.85);
      border: 1px solid rgba(52, 211, 153, 0.35);
      color: #cbd5e1;
      font-size: 11.5px;
      font-weight: 600;
      padding: 5px 10px;
      border-radius: 999px;
    }}
    .pill.accent {{
      background: rgba(16, 185, 129, 0.2);
      color: #6ee7b7;
    }}
  </style>
</head>
<body>
  <div class="brand-row">
    <div class="icon-box">{PIN_SVG}</div>
    <div class="brand-name">MapsLeads</div>
  </div>
  <div class="headline">
    Google Maps Leads &amp; <span>Verified Emails</span> in One Click
  </div>
  <div class="pills">
    <span class="pill accent">Auto-Scroll</span>
    <span class="pill">Email Finder</span>
    <span class="pill">CSV &amp; JSON</span>
  </div>
</body>
</html>"""


def get_marquee_promo_tile():
    """Generates a 1400x560 Chrome Web Store Marquee Promo Tile."""
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <style>
    * {{ box-sizing: border-box; margin: 0; padding: 0; }}
    body {{
      width: {MARQUEE_PROMO_WIDTH}px;
      height: {MARQUEE_PROMO_HEIGHT}px;
      background: radial-gradient(circle at 75% 30%, rgba(16, 185, 129, 0.22) 0%, #0f172a 55%, #020617 100%);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #f8fafc;
      overflow: hidden;
      padding: 56px 72px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 56px;
    }}
    .left {{
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 20px;
    }}
    .brand-row {{
      display: flex;
      align-items: center;
      gap: 14px;
    }}
    .icon-box {{
      width: 52px;
      height: 52px;
      border-radius: 14px;
      background: linear-gradient(135deg, #34d399, #059669);
      color: #022c22;
      padding: 10px;
      box-shadow: 0 8px 24px rgba(16, 185, 129, 0.4);
    }}
    .brand-name {{
      font-size: 30px;
      font-weight: 800;
      letter-spacing: -0.03em;
    }}
    .badge {{
      background: rgba(16, 185, 129, 0.18);
      border: 1px solid rgba(52, 211, 153, 0.45);
      color: #34d399;
      font-size: 13px;
      font-weight: 700;
      padding: 4px 12px;
      border-radius: 999px;
      letter-spacing: 0.04em;
    }}
    .headline {{
      font-size: 52px;
      font-weight: 800;
      line-height: 1.08;
      letter-spacing: -0.03em;
    }}
    .headline span {{
      background: linear-gradient(135deg, #6ee7b7, #10b981);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
    }}
    .sub {{
      font-size: 20px;
      color: #94a3b8;
      line-height: 1.45;
      max-width: 620px;
    }}
    .feature-pills {{
      display: flex;
      gap: 12px;
      margin-top: 4px;
    }}
    .fpill {{
      background: rgba(30, 41, 59, 0.85);
      border: 1px solid rgba(71, 85, 105, 0.7);
      color: #e2e8f0;
      font-size: 14px;
      font-weight: 600;
      padding: 8px 16px;
      border-radius: 999px;
    }}
    .right {{
      width: 500px;
      background: rgba(15, 23, 42, 0.94);
      border: 1px solid rgba(52, 211, 153, 0.45);
      border-radius: 20px;
      padding: 24px;
      box-shadow: 0 28px 60px rgba(0, 0, 0, 0.65);
      display: flex;
      flex-direction: column;
      gap: 16px;
    }}
    .metrics {{
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 10px;
    }}
    .mcard {{
      background: rgba(30, 41, 59, 0.7);
      border: 1px solid rgba(51, 65, 85, 0.7);
      border-radius: 10px;
      padding: 12px;
    }}
    .mlabel {{ font-size: 12px; color: #94a3b8; }}
    .mval {{ font-size: 26px; font-weight: 800; margin-top: 2px; }}
    .row {{
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: rgba(30, 41, 59, 0.55);
      border: 1px solid rgba(51, 65, 85, 0.5);
      border-radius: 10px;
      padding: 11px 14px;
    }}
    .rname {{ font-size: 14px; font-weight: 700; color: #f8fafc; }}
    .rmeta {{ font-size: 12px; color: #94a3b8; margin-top: 2px; }}
    .rtag {{
      background: rgba(16, 185, 129, 0.2);
      border: 1px solid rgba(16, 185, 129, 0.45);
      color: #34d399;
      font-size: 11px;
      font-weight: 700;
      padding: 4px 10px;
      border-radius: 6px;
    }}
    .cta {{
      background: linear-gradient(135deg, #10b981, #059669);
      color: #022c22;
      font-weight: 800;
      font-size: 15px;
      text-align: center;
      padding: 12px;
      border-radius: 10px;
    }}
  </style>
</head>
<body>
  <div class="left">
    <div class="brand-row">
      <div class="icon-box">{PIN_SVG}</div>
      <div class="brand-name">MapsLeads</div>
      <span class="badge">CHROME EXTENSION</span>
    </div>
    <div class="headline">Turn Google Maps Into <span>Verified B2B Leads</span></div>
    <div class="sub">
      Auto-scroll listings, crawl business websites for public emails &amp; social profiles, filter by rating, and export clean CSV or JSON locally.
    </div>
    <div class="feature-pills">
      <span class="fpill">100% Local &amp; Private</span>
      <span class="fpill">3× Faster Email Crawler</span>
      <span class="fpill">CSV · JSON · Clipboard</span>
    </div>
  </div>
  <div class="right">
    <div class="metrics">
      <div class="mcard"><div class="mlabel">Leads</div><div class="mval">128</div></div>
      <div class="mcard"><div class="mlabel">Websites</div><div class="mval" style="color:#38bdf8;">112</div></div>
      <div class="mcard"><div class="mlabel">Emails</div><div class="mval" style="color:#34d399;">94</div></div>
    </div>
    <div class="row">
      <div>
        <div class="rname">Austin Dental Care Center</div>
        <div class="rmeta">★ 4.9 · contact@austindentalcare.com</div>
      </div>
      <span class="rtag">VERIFIED</span>
    </div>
    <div class="row">
      <div>
        <div class="rname">Lone Star Smile Studio</div>
        <div class="rmeta">★ 5.0 · hello@lonestarsmile.com</div>
      </div>
      <span class="rtag">VERIFIED</span>
    </div>
    <div class="cta">⬇ Export 128 Leads to CSV · Copy 94 Emails</div>
  </div>
</body>
</html>"""


def render_screenshot(chrome_path, html_content, output_path, width=SCREENSHOT_WIDTH, height=SCREENSHOT_HEIGHT):
    """Saves HTML content to a temporary file and captures exact pixel dimensions with headless Chrome."""
    with tempfile.NamedTemporaryFile("w", suffix=".html", delete=False, encoding="utf-8") as f:
        f.write(html_content)
        temp_html_path = f.name

    try:
        cmd = [
            chrome_path,
            "--headless=new",
            "--force-device-scale-factor=1",
            f"--window-size={width},{height}",
            f"--screenshot={output_path}",
            "--hide-scrollbars",
            "--disable-gpu",
            f"file://{temp_html_path}"
        ]
        res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        if res.returncode == 0 and os.path.exists(output_path):
            print(f"[✓] Rendered ({width}x{height}): {output_path} ({os.path.getsize(output_path):,} bytes)")
            return True
        else:
            print(f"[✗] Failed to render {output_path}: {res.stderr}")
            return False
    finally:
        if os.path.exists(temp_html_path):
            os.remove(temp_html_path)


def main():
    chrome = find_chrome_binary()
    if not chrome:
        print("[-] Error: Chrome binary not found. Cannot render screenshots.")
        sys.exit(1)

    print(f"[+] Found Chrome at: {chrome}")
    output_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "screenshots")
    os.makedirs(output_dir, exist_ok=True)

    assets = [
        ("screenshot1_extraction.png", get_slide_1(), SCREENSHOT_WIDTH, SCREENSHOT_HEIGHT),
        ("screenshot2_email_finder.png", get_slide_2(), SCREENSHOT_WIDTH, SCREENSHOT_HEIGHT),
        ("screenshot3_export_csv.png", get_slide_3(), SCREENSHOT_WIDTH, SCREENSHOT_HEIGHT),
        ("promo_small_440x280.png", get_small_promo_tile(), SMALL_PROMO_WIDTH, SMALL_PROMO_HEIGHT),
        ("promo_marquee_1400x560.png", get_marquee_promo_tile(), MARQUEE_PROMO_WIDTH, MARQUEE_PROMO_HEIGHT)
    ]

    failed = 0
    for filename, html, width, height in assets:
        out_path = os.path.join(output_dir, filename)
        if not render_screenshot(chrome, html, out_path, width, height):
            failed += 1

    if failed:
        sys.exit(1)

    print(f"\n[✨] Successfully generated all {len(assets)} Chrome Web Store assets in: {output_dir}")


if __name__ == "__main__":
    main()
