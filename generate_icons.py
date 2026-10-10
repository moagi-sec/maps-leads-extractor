#!/usr/bin/env python3
"""
generate_icons.py - Pure Python PNG Generator (No PIL/Pillow needed)
Generates emerald-themed production icons for MapsLeads extension.
Uses struct and zlib to write valid PNG format chunks (IHDR, IDAT, IEND).
"""

import os
import struct
import zlib
import math

def write_png(width, height, rgba_data, output_path):
    """
    rgba_data: list of bytearrays or bytes, each of length width * 4 (one per scanline)
    """
    def chunk(chunk_type, data):
        length = struct.pack(">I", len(data))
        crc = struct.pack(">I", zlib.crc32(chunk_type + data) & 0xffffffff)
        return length + chunk_type + data + crc

    # PNG Signature
    png_sig = b"\x89PNG\r\n\x1a\n"

    # IHDR Chunk: width, height, bit_depth=8, color_type=6 (RGBA), comp=0, filter=0, interlace=0
    ihdr_data = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    ihdr = chunk(b"IHDR", ihdr_data)

    # IDAT Chunk: raw scanlines prepended with filter type byte (0 = None)
    raw_scanlines = bytearray()
    for row in rgba_data:
        raw_scanlines.append(0)  # filter type 0
        raw_scanlines.extend(row)

    compressed = zlib.compress(bytes(raw_scanlines), 9)
    idat = chunk(b"IDAT", compressed)

    # IEND Chunk
    iend = chunk(b"IEND", b"")

    os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)
    with open(output_path, "wb") as f:
        f.write(png_sig + ihdr + idat + iend)

def create_mapsleads_icon(size):
    """
    Creates an emerald-themed app icon:
    - Rounded squircle with emerald gradient (#059669 to #10b981)
    - Subtle inner border and drop-shadow
    - Clean white map pin with a target/crosshair/lead center dot
    """
    rows = []
    radius = size * 0.22
    center_x = size / 2.0
    center_y = size / 2.0

    # Colors
    c_emerald_dark = (5, 150, 105)    # #059669
    c_emerald_light = (16, 185, 129)  # #10b981
    c_emerald_accent = (52, 211, 153) # #34d399
    c_white = (255, 255, 255)

    for y in range(size):
        row = bytearray()
        # Vertical gradient factor from 0.0 (top) to 1.0 (bottom)
        gy = y / float(size - 1) if size > 1 else 0

        for x in range(size):
            # Check rounded squircle corner distance
            # Distance from nearest edge
            dx = min(x, size - 1 - x)
            dy = min(y, size - 1 - y)

            in_box = True
            alpha_corner = 1.0

            if dx < radius and dy < radius:
                # Corner region
                dist = math.sqrt((radius - dx) ** 2 + (radius - dy) ** 2)
                if dist > radius:
                    in_box = False
                elif dist > radius - 1.0:
                    alpha_corner = max(0.0, radius - dist)

            if not in_box:
                row.extend([0, 0, 0, 0])
                continue

            # Base gradient
            r = int(c_emerald_light[0] * (1.0 - gy) + c_emerald_dark[0] * gy)
            g = int(c_emerald_light[1] * (1.0 - gy) + c_emerald_dark[1] * gy)
            b = int(c_emerald_light[2] * (1.0 - gy) + c_emerald_dark[2] * gy)
            a = int(255 * alpha_corner)

            # Draw Map Pin / Lead Target Graphic in center
            # Map Pin coordinates normalized relative to center
            # Head of pin: circle at (center_x, center_y - size * 0.12)
            # Tip of pin: (center_x, center_y + size * 0.28)
            pin_head_y = center_y - size * 0.08
            pin_radius = size * 0.26
            dist_to_head = math.sqrt((x - center_x) ** 2 + (y - pin_head_y) ** 2)

            in_pin = False
            alpha_pin = 0.0

            if dist_to_head <= pin_radius:
                in_pin = True
                if dist_to_head > pin_radius - 1.0:
                    alpha_pin = max(0.0, pin_radius - dist_to_head)
                else:
                    alpha_pin = 1.0
            elif y >= pin_head_y and y <= center_y + size * 0.28:
                # Triangle taper down to pin tip
                tip_y = center_y + size * 0.28
                progress = (y - pin_head_y) / (tip_y - pin_head_y)
                # Tangent width along taper
                half_w = pin_radius * (1.0 - progress * 0.9)
                dist_x = abs(x - center_x)
                if dist_x <= half_w:
                    in_pin = True
                    if dist_x > half_w - 0.8:
                        alpha_pin = max(0.0, half_w - dist_x)
                    else:
                        alpha_pin = 1.0

            # Cutout inner circle (target dot)
            inner_radius = size * 0.10
            dist_to_inner = math.sqrt((x - center_x) ** 2 + (y - pin_head_y) ** 2)
            if dist_to_inner <= inner_radius:
                in_pin = False
                alpha_pin = 0.0

            # Composite pin color onto background
            if in_pin and alpha_pin > 0:
                pr, pg, pb = c_white
                # Alpha blend
                r = int(r * (1.0 - alpha_pin) + pr * alpha_pin)
                g = int(g * (1.0 - alpha_pin) + pg * alpha_pin)
                b = int(b * (1.0 - alpha_pin) + pb * alpha_pin)

            # Subtle border highlight on top edge
            if y == 0 or (y == 1 and in_box):
                r = min(255, int(r * 1.15))
                g = min(255, int(g * 1.15))
                b = min(255, int(b * 1.15))

            row.extend([r, g, b, a])

        rows.append(row)
    return rows

def generate_all_icons():
    sizes = [16, 48, 128]
    targets = ["icons", "."]  # both in icons/ and root for convenience
    for size in sizes:
        rgba = create_mapsleads_icon(size)
        # Write to icons/icon{size}.png
        path1 = f"icons/icon{size}.png"
        write_png(size, size, rgba, path1)
        print(f"Generated {path1} ({size}x{size})")

        # Also write root icon{size}.png
        path2 = f"icon{size}.png"
        write_png(size, size, rgba, path2)
        print(f"Generated {path2} ({size}x{size})")

if __name__ == "__main__":
    generate_all_icons()
