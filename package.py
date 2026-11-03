#!/usr/bin/env python3
"""
package.py - MapsLeads Extension Packaging Utility
Validates Manifest V3 extension bundle and creates a clean, store-ready ZIP archive in dist/.
"""

import os
import sys
import json
import zipfile

REQUIRED_FILES = [
    "manifest.json",
    "background.js",
    "content.js",
    "styles.css",
    "popup.html",
    "popup.js",
    "icons/icon16.png",
    "icons/icon48.png",
    "icons/icon128.png"
]

EXCLUDED_PATTERNS = [
    ".git",
    ".DS_Store",
    "__pycache__",
    "package.py",
    "generate_icons.py",
    "build_screenshots.py",
    "STORE_LISTING.md",
    "CHROMEWEBSTORE.md",
    "PRIVACY.md",
    "README.md",
    "dist",
    "docs",
    "screenshots",
    ".gitignore",
    "icon16.png",
    "icon48.png",
    "icon128.png"
]

def validate_manifest(root_dir):
    manifest_path = os.path.join(root_dir, "manifest.json")
    if not os.path.exists(manifest_path):
        raise FileNotFoundError("manifest.json not found in root directory!")
    
    with open(manifest_path, "r", encoding="utf-8") as f:
        manifest = json.load(f)

    if manifest.get("manifest_version") != 3:
        raise ValueError(f"Expected manifest_version: 3, found: {manifest.get('manifest_version')}")

    version = manifest.get("version", "1.0.0")
    print(f"[+] Loaded manifest: {manifest.get('name')} v{version}")
    return manifest, version

def validate_bundle_files(root_dir):
    missing = []
    for req in REQUIRED_FILES:
        full_path = os.path.join(root_dir, req)
        if not os.path.exists(full_path):
            missing.append(req)

    if missing:
        raise FileNotFoundError(f"Missing required extension files: {', '.join(missing)}")
    print(f"[✓] All {len(REQUIRED_FILES)} required extension files verified.")

def create_dist_zip(root_dir, version):
    dist_dir = os.path.join(root_dir, "dist")
    os.makedirs(dist_dir, exist_ok=True)
    zip_filename = f"maps-leads-extractor-v{version}.zip"
    zip_path = os.path.join(dist_dir, zip_filename)

    included_count = 0
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
        for root, dirs, files in os.walk(root_dir):
            # Prune excluded directories
            dirs[:] = [d for d in dirs if not any(ex in d for ex in EXCLUDED_PATTERNS)]
            
            for file in files:
                rel_path = os.path.relpath(os.path.join(root, file), root_dir)
                
                # Check exclusions
                if any(rel_path.startswith(ex) or rel_path == ex for ex in EXCLUDED_PATTERNS):
                    continue
                if file.endswith(".py") or file.endswith(".pyc"):
                    continue

                full_path = os.path.join(root, file)
                zf.write(full_path, arcname=rel_path)
                included_count += 1
                print(f"  + Added: {rel_path}")

    zip_size = os.path.getsize(zip_path)
    print(f"\n[✨] Extension package successfully created: {zip_path}")
    print(f"    Total files packaged: {included_count}")
    print(f"    Archive size: {zip_size:,} bytes")
    return zip_path

def main():
    root_dir = os.path.dirname(os.path.abspath(__file__))
    try:
        manifest, version = validate_manifest(root_dir)
        validate_bundle_files(root_dir)
        create_dist_zip(root_dir, version)
    except Exception as e:
        print(f"[-] Packaging error: {e}", file=sys.stderr)
        sys.exit(1)

if __name__ == "__main__":
    main()
