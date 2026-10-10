#!/usr/bin/env python3
"""
build_screenshots.py - Chrome Web Store Marketing Screenshot Generator
Renders pixel-perfect 1280x800 marketing screenshots using headless Google Chrome.
"""

import os
import sys
import shutil
import subprocess
import tempfile

SCREENSHOT_WIDTH = 1280
SCREENSHOT_HEIGHT = 800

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
      padding: 40px 60px;
    }}
    .header {{
      text-align: center;
      margin-bottom: 28px;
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
      margin-bottom: 12px;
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
      font-size: 17px;
      color: #94a3b8;
      max-width: 760px;
      line-height: 1.4;
    }}
    .canvas {{
      flex: 1;
      width: 100%;
      max-width: 1140px;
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
    visual = """
    <div style="display:flex; width:100%; height:100%; background:#0b1120;">
      <!-- Mock Google Maps Sidebar -->
      <div style="width: 380px; height: 100%; border-right: 1px solid #1e293b; background: #0f172a; padding: 18px; display: flex; flex-direction: column; gap: 12px;">
        <div style="background: #1e293b; padding: 10px 14px; border-radius: 8px; font-size: 13px; color: #cbd5e1; display:flex; justify-content:space-between; align-items:center;">
          <span>📍 Dentists in Austin, TX</span>
          <span style="font-size: 11px; color:#10b981; font-weight:600;">38 Results</span>
        </div>
        
        <!-- Result card 1 -->
        <div style="background: rgba(30, 41, 59, 0.7); border: 1px solid #334155; border-radius: 10px; padding: 14px;">
          <div style="font-weight: 700; font-size: 15px; color:#f8fafc;">Austin Dental Care Center</div>
          <div style="font-size: 12px; color: #fbbf24; margin-top: 2px;">★ 4.9 (248 reviews) · Dental Clinic</div>
          <div style="font-size: 12px; color: #94a3b8; margin-top: 4px;">4500 S Congress Ave, Austin, TX</div>
          <div style="font-size: 12px; color: #34d399; margin-top: 4px;">austindentalcare.com · (512) 555-0192</div>
        </div>

        <!-- Result card 2 -->
        <div style="background: rgba(30, 41, 59, 0.7); border: 1px solid #334155; border-radius: 10px; padding: 14px;">
          <div style="font-weight: 700; font-size: 15px; color:#f8fafc;">Capital City Family Dentistry</div>
          <div style="font-size: 12px; color: #fbbf24; margin-top: 2px;">★ 4.8 (189 reviews) · Cosmetic Dentist</div>
          <div style="font-size: 12px; color: #94a3b8; margin-top: 4px;">1200 W 6th St, Austin, TX</div>
          <div style="font-size: 12px; color: #34d399; margin-top: 4px;">capitalcitydentistry.org · (512) 555-0144</div>
        </div>

        <!-- Result card 3 -->
        <div style="background: rgba(30, 41, 59, 0.4); border: 1px solid #1e293b; border-radius: 10px; padding: 14px;">
          <div style="font-weight: 700; font-size: 15px; color:#f8fafc;">South Congress Orthodontics</div>
          <div style="font-size: 12px; color: #fbbf24; margin-top: 2px;">★ 4.9 (95 reviews) · Orthodontist</div>
          <div style="font-size: 12px; color: #94a3b8; margin-top: 4px;">2104 S 1st St, Austin, TX</div>
        </div>
      </div>

      <!-- Mock Maps Map View + Floating HUD Dock -->
      <div style="flex:1; position:relative; background: radial-gradient(circle at 60% 40%, #1e293b 0%, #090d16 100%); display:flex; align-items:flex-end; justify-content:center; padding: 30px;">
        <!-- Simulated Map Pins -->
        <div style="position:absolute; top: 70px; left: 120px; background:#ef4444; color:#fff; padding:4px 10px; border-radius:14px; font-size:12px; font-weight:700; box-shadow:0 4px 12px rgba(239,68,68,0.4);">📍 Austin Dental Care</div>
        <div style="position:absolute; top: 180px; left: 340px; background:#ef4444; color:#fff; padding:4px 10px; border-radius:14px; font-size:12px; font-weight:700; box-shadow:0 4px 12px rgba(239,68,68,0.4);">📍 Capital Dentistry</div>
        <div style="position:absolute; top: 220px; left: 160px; background:#ef4444; color:#fff; padding:4px 10px; border-radius:14px; font-size:12px; font-weight:700;">📍 South Congress</div>

        <!-- MapsLeads Floating HUD Dock -->
        <div style="width: 480px; background: rgba(15, 23, 42, 0.95); backdrop-filter: blur(20px); border: 1px solid rgba(52, 211, 153, 0.4); border-radius: 16px; padding: 18px; box-shadow: 0 20px 40px rgba(0,0,0,0.6); z-index: 10;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom: 14px;">
            <div style="display:flex; align-items:center; gap:8px;">
              <div style="width:20px; height:20px; background:#10b981; border-radius:50%; display:flex; align-items:center; justify-content:center; font-size:11px; font-weight:900; color:#064e3b;">✓</div>
              <span style="font-weight:700; font-size:15px; color:#fff;">MapsLeads Control Dock</span>
              <span style="background:rgba(16,185,129,0.2); color:#34d399; font-size:10px; font-weight:700; padding:2px 8px; border-radius:4px;">PRO ACTIVE</span>
            </div>
            <span style="font-size:12px; color:#94a3b8;">Auto-scrolling: Active</span>
          </div>

          <div style="display:grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 14px;">
            <div style="background:#1e293b; padding:10px; border-radius:8px; text-align:center;">
              <div style="font-size:11px; color:#94a3b8;">Leads Collected</div>
              <div style="font-size:22px; font-weight:800; color:#fff;">38</div>
            </div>
            <div style="background:#1e293b; padding:10px; border-radius:8px; text-align:center;">
              <div style="font-size:11px; color:#94a3b8;">Websites Found</div>
              <div style="font-size:22px; font-weight:800; color:#38bdf8;">34</div>
            </div>
            <div style="background:#1e293b; padding:10px; border-radius:8px; text-align:center;">
              <div style="font-size:11px; color:#94a3b8;">Emails Verified</div>
              <div style="font-size:22px; font-weight:800; color:#34d399;">29</div>
            </div>
          </div>

          <div style="display:flex; gap:10px;">
            <div style="flex:1; background:#ef4444; color:#fff; padding:10px; border-radius:8px; text-align:center; font-weight:700; font-size:12px;">■ Stop Auto-Scroll</div>
            <div style="flex:1; background:#10b981; color:#064e3b; padding:10px; border-radius:8px; text-align:center; font-weight:700; font-size:12px;">⬇ Export 38 Leads CSV</div>
          </div>
        </div>
      </div>
    </div>
    """
    return create_html_template(
        "Automated <span>Google Maps</span> Lead Scraper",
        "Extract names, categories, phones, star ratings, and websites instantly with seamless auto-scrolling.",
        "Feature 1 · Auto-Scroll & Scrape",
        visual
    )

def get_slide_2():
    visual = """
    <div style="display:flex; width:100%; height:100%; background:#0f172a; padding: 30px; gap: 24px; align-items:center;">
      <!-- Left side: Enrichment pipeline -->
      <div style="flex:1; display:flex; flex-direction:column; gap: 16px;">
        <div style="background:#1e293b; border: 1px solid #334155; border-radius:12px; padding:18px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <span style="font-size:12px; color:#38bdf8; font-weight:700;">1. DISCOVER WEBSITE</span>
            <span style="color:#10b981; font-size:12px;">✓ Verified</span>
          </div>
          <div style="font-size:14px; font-weight:600; color:#fff;">https://austindentalcare.com</div>
          <div style="font-size:12px; color:#94a3b8; margin-top:4px;">Fetched in background service worker without opening new tabs.</div>
        </div>

        <div style="background:#1e293b; border: 1px solid #334155; border-radius:12px; padding:18px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <span style="font-size:12px; color:#a855f7; font-weight:700;">2. DEEP SUBPAGE CRAWLER</span>
            <span style="color:#10b981; font-size:12px;">✓ 2 Subpages Checked</span>
          </div>
          <div style="font-size:13px; color:#cbd5e1; font-family:monospace;">/contact-us · /about-us</div>
          <div style="font-size:12px; color:#94a3b8; margin-top:4px;">Automatic multi-page regex inspection filters out image assets and junk scripts.</div>
        </div>

        <div style="background: rgba(16, 185, 129, 0.1); border: 1px solid rgba(16, 185, 129, 0.4); border-radius:12px; padding:18px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <span style="font-size:12px; color:#34d399; font-weight:700;">3. EXTRACTED CONTACT DATA</span>
            <span style="background:#10b981; color:#064e3b; font-size:10px; font-weight:800; padding:2px 8px; border-radius:4px;">CONFIRMED</span>
          </div>
          <div style="font-size:15px; font-weight:700; color:#34d399;">contact@austindentalcare.com</div>
          <div style="font-size:12px; color:#cbd5e1; margin-top:6px; display:flex; gap:12px;">
            <span>📸 instagram.com/austindental</span>
            <span>💼 linkedin.com/company/austin-dental</span>
          </div>
        </div>
      </div>

      <!-- Right side: Enriched Card Preview -->
      <div style="width: 440px; background:#1e293b; border: 1px solid #475569; border-radius:16px; padding:24px; box-shadow: 0 16px 36px rgba(0,0,0,0.5);">
        <div style="font-size:11px; color:#94a3b8; text-transform:uppercase; letter-spacing:0.05em; font-weight:700;">Enriched Business Record</div>
        <div style="font-size:20px; font-weight:800; color:#fff; margin-top:4px;">Austin Dental Care Center</div>
        <div style="margin-top:16px; display:flex; flex-direction:column; gap:10px; font-size:13px;">
          <div style="display:flex; justify-content:space-between; border-bottom:1px solid #334155; padding-bottom:6px;">
            <span style="color:#94a3b8;">Email Address</span>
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
            <span style="color:#38bdf8;">austin-dental</span>
          </div>
          <div style="display:flex; justify-content:space-between; padding-bottom:4px;">
            <span style="color:#94a3b8;">Website</span>
            <span style="color:#fff;">austindentalcare.com</span>
          </div>
        </div>
      </div>
    </div>
    """
    return create_html_template(
        "Deep <span>Email & Social Media</span> Discovery",
        "Automatically crawls business websites and subpages (/contact, /about) to extract verified emails & social profiles.",
        "Feature 2 · Contact Enrichment",
        visual
    )

def get_slide_3():
    visual = """
    <div style="display:flex; flex-direction:column; width:100%; height:100%; background:#0b1120; padding:24px;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
        <div style="display:flex; align-items:center; gap:10px;">
          <div style="background:#10b981; color:#064e3b; font-weight:900; font-size:12px; padding:4px 10px; border-radius:6px;">CSV EXPORT</div>
          <span style="font-weight:700; font-size:15px; color:#fff;">maps-leads-2026-10-08.csv</span>
          <span style="color:#94a3b8; font-size:12px;">(UTF-8 BOM Encoded · Excel & Sheets Ready)</span>
        </div>
        <div style="background:rgba(56, 189, 248, 0.15); border:1px solid rgba(56,189,248,0.3); color:#38bdf8; font-size:12px; font-weight:600; padding:4px 12px; border-radius:6px;">
          Ready for CRM / Cold Outreach
        </div>
      </div>

      <!-- SpreadSheet table preview -->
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
              <th style="padding:10px 14px;">Instagram</th>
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
              <td style="padding:10px 14px; color:#94a3b8;">@austindental</td>
            </tr>
            <tr style="border-bottom:1px solid #1e293b; color:#f8fafc;">
              <td style="padding:10px 14px; font-weight:600;">Capital Family Dentistry</td>
              <td style="padding:10px 14px; color:#cbd5e1;">Dentist</td>
              <td style="padding:10px 14px; color:#fbbf24;">4.8 (189)</td>
              <td style="padding:10px 14px;">(512) 555-0144</td>
              <td style="padding:10px 14px; color:#34d399; font-weight:600;">info@capitaldentistry.org</td>
              <td style="padding:10px 14px; color:#38bdf8;">capitaldentistry.org</td>
              <td style="padding:10px 14px; color:#94a3b8;">@capitaldent</td>
            </tr>
            <tr style="border-bottom:1px solid #1e293b; color:#f8fafc;">
              <td style="padding:10px 14px; font-weight:600;">Lone Star Smile Studio</td>
              <td style="padding:10px 14px; color:#cbd5e1;">Cosmetic Dentist</td>
              <td style="padding:10px 14px; color:#fbbf24;">5.0 (72)</td>
              <td style="padding:10px 14px;">(512) 555-0211</td>
              <td style="padding:10px 14px; color:#34d399; font-weight:600;">hello@lonestarsmile.com</td>
              <td style="padding:10px 14px; color:#38bdf8;">lonestarsmile.com</td>
              <td style="padding:10px 14px; color:#94a3b8;">@lonestarsmiles</td>
            </tr>
            <tr style="border-bottom:1px solid #1e293b; color:#f8fafc;">
              <td style="padding:10px 14px; font-weight:600;">Hill Country Pediatrics</td>
              <td style="padding:10px 14px; color:#cbd5e1;">Pediatric Care</td>
              <td style="padding:10px 14px; color:#fbbf24;">4.7 (110)</td>
              <td style="padding:10px 14px;">(512) 555-0388</td>
              <td style="padding:10px 14px; color:#34d399; font-weight:600;">care@hillcountrypeds.org</td>
              <td style="padding:10px 14px; color:#38bdf8;">hillcountrypeds.org</td>
              <td style="padding:10px 14px; color:#94a3b8;">@hillcountrykids</td>
            </tr>
            <tr style="color:#f8fafc;">
              <td style="padding:10px 14px; font-weight:600;">Zilker Wellness Dental</td>
              <td style="padding:10px 14px; color:#cbd5e1;">Dental Clinic</td>
              <td style="padding:10px 14px; color:#fbbf24;">4.9 (134)</td>
              <td style="padding:10px 14px;">(512) 555-0722</td>
              <td style="padding:10px 14px; color:#34d399; font-weight:600;">appointments@zilkerdental.com</td>
              <td style="padding:10px 14px; color:#38bdf8;">zilkerdental.com</td>
              <td style="padding:10px 14px; color:#94a3b8;">@zilkerdental</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
    """
    return create_html_template(
        "One-Click <span>Clean CSV</span> Export",
        "Instant clean export with standard RFC 4180 escaping and UTF-8 encoding. Seamless import into HubSpot, Salesforce, or Google Sheets.",
        "Feature 3 · Export & CRM Ready",
        visual
    )

def render_screenshot(chrome_path, html_content, output_path):
    """Saves HTML content to temporary file and runs headless Chrome to capture it."""
    with tempfile.NamedTemporaryFile("w", suffix=".html", delete=False) as f:
        f.write(html_content)
        temp_html_path = f.name

    try:
        cmd = [
            chrome_path,
            "--headless=new",
            f"--window-size={SCREENSHOT_WIDTH},{SCREENSHOT_HEIGHT}",
            f"--screenshot={output_path}",
            "--hide-scrollbars",
            "--disable-gpu",
            f"file://{temp_html_path}"
        ]
        res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        if res.returncode == 0 and os.path.exists(output_path):
            print(f"[✓] Rendered: {output_path} ({os.path.getsize(output_path)} bytes)")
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

    slides = [
        ("screenshot1_extraction.png", get_slide_1()),
        ("screenshot2_email_finder.png", get_slide_2()),
        ("screenshot3_export_csv.png", get_slide_3())
    ]

    for filename, html in slides:
        out_path = os.path.join(output_dir, filename)
        render_screenshot(chrome, html, out_path)

    print(f"\n[✨] Successfully generated all Chrome Web Store marketing screenshots in: {output_dir}")

if __name__ == "__main__":
    main()
