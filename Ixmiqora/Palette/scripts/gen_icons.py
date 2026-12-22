"""Regenerates the app icons (needs Pillow for the PNGs: pip install pillow).

Writes icons/icon-*.png AND icons/icon.svg. The SVG is a genuine vector favicon — the same
mark the PNGs rasterize (indigo→pink gradient rounded square + five palette dots). It replaced
a 2.1 MB pseudo-SVG that embedded a base64 PNG (audit PAL-007).
"""
from PIL import Image, ImageDraw
import os
os.makedirs('icons', exist_ok=True)

SVG = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="Ixmiqora Palette">
       embedded a 1024x1024 base64 PNG in a single raster <image> — the heaviest asset in the app,
       fetched on every visit for a tab icon. This is the same mark gen_icons.py rasterizes into
       the PNG icons: an indigo→pink gradient rounded square with five palette dots. -->
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#6366f1"/>
      <stop offset="1" stop-color="#ec4899"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="96" fill="url(#bg)"/>
  <g fill="#ffffff" fill-opacity="0.92">
    <circle cx="160" cy="180" r="42"/>
    <circle cx="256" cy="140" r="42"/>
    <circle cx="352" cy="180" r="42"/>
    <circle cx="352" cy="290" r="42"/>
    <circle cx="256" cy="310" r="92"/>
  </g>
</svg>
'''
with open('icons/icon.svg', 'w') as f:
    f.write(SVG)

def make(size, pad=0.0):
    S = size * 4
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    bg = Image.new('RGBA', (S, S))
    px = bg.load()
    for y in range(S):
        for x in range(S):
            t = (x + y) / (2 * S)
            px[x, y] = (int(99 + (236 - 99) * t), int(102 + (72 - 102) * t), int(241 + (153 - 241) * t), 255)
    mask = Image.new('L', (S, S), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, S, S], radius=int(S * .1875) if pad == 0 else 0, fill=255)
    img.paste(bg, (0, 0), mask)
    d = ImageDraw.Draw(img)
    k = S / 512
    inner = 1 - pad * 2
    def c(cx, cy, r):
        cx = S / 2 + (cx * k - S / 2) * inner; cy = S / 2 + (cy * k - S / 2) * inner; r = r * k * inner
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(255, 255, 255, 235))
    for cx, cy in [(160, 180), (256, 140), (352, 180), (352, 290)]: c(cx, cy, 42)
    c(256, 310, 92)
    return img.resize((size, size), Image.LANCZOS)

make(192).save('icons/icon-192.png')
make(512).save('icons/icon-512.png')
make(512, 0.18).save('icons/maskable-512.png')
print('icons written (icon.svg + PNGs)')
