"""Génère des visuels d'illustration plats (1600x1000) pour la démo.
Usage : python3 db/make_demo_images.py <dossier_sortie>
"""
import sys, os, random
from PIL import Image, ImageDraw, ImageFont, ImageFilter

W, H = 1600, 1000
OUT = sys.argv[1] if len(sys.argv) > 1 else "uploads/demo"
os.makedirs(OUT, exist_ok=True)

PALETTES = [
    dict(wall=(236, 228, 214), floor=(196, 160, 120), accent=(31, 92, 84), soft=(214, 196, 170), wood=(150, 104, 66)),
    dict(wall=(226, 232, 228), floor=(178, 150, 118), accent=(176, 96, 58), soft=(200, 210, 200), wood=(120, 86, 60)),
    dict(wall=(240, 234, 226), floor=(160, 128, 98), accent=(52, 74, 120), soft=(222, 206, 186), wood=(136, 96, 64)),
    dict(wall=(232, 226, 236), floor=(186, 162, 136), accent=(120, 72, 96), soft=(214, 200, 214), wood=(110, 80, 58)),
]

def font(size):
    for p in ["/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"]:
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()

def shade(c, k):
    return tuple(max(0, min(255, int(v * k))) for v in c)

def base(p, horizon=640):
    im = Image.new("RGB", (W, H), p["wall"])
    d = ImageDraw.Draw(im)
    # dégradé léger du mur
    for y in range(horizon):
        k = 1.04 - 0.08 * (y / horizon)
        d.line([(0, y), (W, y)], fill=shade(p["wall"], k))
    # sol en lames
    for y in range(horizon, H):
        k = 0.9 + 0.1 * ((y - horizon) / (H - horizon))
        d.line([(0, y), (W, y)], fill=shade(p["floor"], k))
    for x in range(-400, W + 400, 140):
        d.line([(W / 2 + (x - W / 2) * 0.35, horizon), (x, H)], fill=shade(p["floor"], 0.86), width=2)
    d.rectangle([0, horizon - 8, W, horizon], fill=shade(p["wall"], 0.85))  # plinthe
    return im, d

def window(d, p, x, y, w, h):
    d.rectangle([x - 10, y - 10, x + w + 10, y + h + 10], fill=(250, 250, 248))
    sky_top, sky_bot = (150, 196, 228), (214, 234, 244)
    for i in range(h):
        t = i / h
        c = tuple(int(a + (b - a) * t) for a, b in zip(sky_top, sky_bot))
        d.line([(x, y + i), (x + w, y + i)], fill=c)
    # palmier stylisé
    px = x + w * 0.7
    d.line([(px, y + h), (px - 10, y + h * 0.35)], fill=(110, 84, 60), width=9)
    for ang in [(-120, -40), (-60, 10), (-10, 60), (40, 110)]:
        d.pieslice([px - 90, y + h * 0.35 - 60, px + 70, y + h * 0.35 + 60], ang[0], ang[1], fill=(64, 128, 84))
    d.line([(x + w / 2, y), (x + w / 2, y + h)], fill=(250, 250, 248), width=10)
    d.line([(x, y + h / 2), (x + w, y + h / 2)], fill=(250, 250, 248), width=10)
    # rideaux
    d.rectangle([x - 70, y - 30, x - 14, y + h + 60], fill=p["soft"])
    d.rectangle([x + w + 14, y - 30, x + w + 70, y + h + 60], fill=p["soft"])

def plant(d, x, y):
    d.rectangle([x - 34, y - 70, x + 34, y], fill=(200, 120, 80))
    for i, (dx, dy) in enumerate([(-50, -190), (0, -230), (50, -180), (-20, -150), (30, -140)]):
        d.ellipse([x + dx - 34, y - 70 + dy, x + dx + 34, y - 70 + dy + 120], fill=(56 + i * 8, 120 + i * 6, 78))

def frame_art(d, p, x, y, w, h):
    d.rectangle([x, y, x + w, y + h], fill=(250, 248, 244), outline=p["wood"], width=8)
    d.ellipse([x + w * 0.2, y + h * 0.25, x + w * 0.6, y + h * 0.75], fill=p["accent"])
    d.rectangle([x + w * 0.5, y + h * 0.45, x + w * 0.85, y + h * 0.8], fill=p["soft"])

def salon(p):
    im, d = base(p)
    window(d, p, 980, 170, 380, 300)
    frame_art(d, p, 260, 180, 300, 200)
    # canapé
    d.rounded_rectangle([180, 500, 900, 700], 30, fill=p["accent"])
    d.rounded_rectangle([150, 560, 260, 760], 26, fill=shade(p["accent"], 0.85))
    d.rounded_rectangle([820, 560, 930, 760], 26, fill=shade(p["accent"], 0.85))
    d.rounded_rectangle([240, 620, 860, 760], 20, fill=shade(p["accent"], 1.1))
    for cx in (330, 720):
        d.rounded_rectangle([cx - 70, 540, cx + 70, 640], 22, fill=p["soft"])
    # table basse et tapis
    d.ellipse([300, 820, 1100, 960], fill=shade(p["soft"], 0.95))
    d.rounded_rectangle([480, 800, 900, 850], 12, fill=p["wood"])
    d.rectangle([510, 850, 530, 910], fill=p["wood"]); d.rectangle([850, 850, 870, 910], fill=p["wood"])
    plant(d, 1430, 760)
    return im

def chambre(p):
    im, d = base(p, 620)
    window(d, p, 1100, 160, 300, 280)
    # tête de lit
    d.rounded_rectangle([280, 300, 960, 620], 30, fill=p["wood"])
    # lit
    d.rounded_rectangle([240, 560, 1000, 820], 24, fill=(248, 246, 242))
    d.rectangle([240, 700, 1000, 820], fill=p["accent"])
    for cx in (420, 800):
        d.rounded_rectangle([cx - 120, 520, cx + 120, 610], 30, fill=(252, 252, 250), outline=(225, 222, 215), width=3)
    # chevets et lampes
    for x in (110, 1030):
        d.rounded_rectangle([x, 600, x + 150, 760], 10, fill=p["wood"])
        d.line([(x + 75, 600), (x + 75, 500)], fill=(90, 80, 70), width=6)
        d.polygon([(x + 30, 500), (x + 120, 500), (x + 100, 430), (x + 50, 430)], fill=p["soft"])
    frame_art(d, p, 500, 140, 240, 130)
    return im

def cuisine(p):
    im, d = base(p, 660)
    window(d, p, 640, 150, 320, 220)
    # meubles hauts
    d.rectangle([120, 120, 560, 330], fill=shade(p["soft"], 1.05), outline=shade(p["soft"], 0.8), width=4)
    d.rectangle([1040, 120, 1480, 330], fill=shade(p["soft"], 1.05), outline=shade(p["soft"], 0.8), width=4)
    for x in (340, 1260):
        d.line([(x, 120), (x, 330)], fill=shade(p["soft"], 0.8), width=4)
    # plan de travail
    d.rectangle([100, 470, 1500, 500], fill=(60, 60, 64))
    d.rectangle([100, 500, 1500, 760], fill=p["accent"])
    for x in range(100, 1500, 233):
        d.line([(x, 500), (x, 760)], fill=shade(p["accent"], 0.8), width=4)
        d.line([(x + 100, 620), (x + 140, 620)], fill=(220, 220, 220), width=6)
    # crédence
    for x in range(100, 1500, 60):
        for y in range(380, 470, 30):
            d.rectangle([x, y, x + 58, y + 28], fill=(242, 242, 240), outline=(220, 218, 214))
    # plaque, évier
    d.rectangle([260, 455, 480, 470], fill=(30, 30, 30))
    d.rounded_rectangle([760, 455, 980, 472], 6, fill=(190, 194, 198))
    d.line([(870, 455), (870, 400), (910, 400)], fill=(160, 164, 168), width=8)
    # îlot avec tabourets
    d.rectangle([420, 820, 1180, 850], fill=p["wood"])
    for x in (500, 800, 1100):
        d.ellipse([x - 50, 870, x + 50, 900], fill=(50, 50, 52))
        d.line([(x, 900), (x, 990)], fill=(50, 50, 52), width=8)
    return im

def sdb(p):
    im = Image.new("RGB", (W, H), (244, 244, 242))
    d = ImageDraw.Draw(im)
    for x in range(0, W, 100):
        for y in range(0, 700, 50):
            d.rectangle([x, y, x + 98, y + 48], fill=(238, 240, 240), outline=(222, 224, 224))
    d.rectangle([0, 700, W, H], fill=shade(p["soft"], 0.9))
    # douche vitrée
    d.rectangle([980, 120, 1460, 880], fill=(220, 236, 240), outline=(190, 200, 204), width=6)
    d.line([(1300, 160), (1300, 260)], fill=(160, 164, 168), width=8)
    d.ellipse([1250, 240, 1350, 280], fill=(170, 174, 178))
    # meuble vasque
    d.rectangle([200, 520, 760, 780], fill=p["wood"])
    d.line([(480, 520), (480, 780)], fill=shade(p["wood"], 0.8), width=4)
    d.rounded_rectangle([300, 480, 660, 530], 20, fill=(252, 252, 252))
    d.line([(480, 480), (480, 430), (530, 430)], fill=(160, 164, 168), width=8)
    # miroir
    d.rounded_rectangle([290, 150, 670, 400], 120, fill=(214, 228, 236), outline=p["accent"], width=10)
    # serviettes
    d.rectangle([800, 300, 900, 520], fill=p["accent"])
    d.rectangle([800, 290, 900, 300], fill=(160, 164, 168))
    plant(d, 100, 860)
    return im

def facade(p):
    im = Image.new("RGB", (W, H), (0, 0, 0))
    d = ImageDraw.Draw(im)
    for y in range(H):
        t = y / H
        d.line([(0, y), (W, y)], fill=(int(140 + 80 * t), int(190 + 40 * t), int(230 + 15 * t)))
    d.rectangle([0, 850, W, H], fill=(196, 184, 160))
    # immeuble
    bx0, bx1 = 360, 1240
    d.rectangle([bx0, 180, bx1, 860], fill=shade(p["wall"], 1.0))
    d.rectangle([bx0 - 20, 160, bx1 + 20, 190], fill=shade(p["wall"], 0.8))
    for row in range(4):
        y = 230 + row * 150
        d.rectangle([bx0, y + 100, bx1, y + 112], fill=shade(p["wall"], 0.82))  # balcons
        for col in range(5):
            x = bx0 + 50 + col * 165
            d.rectangle([x, y, x + 110, y + 95], fill=(150, 190, 210), outline=(250, 250, 250), width=6)
            d.rectangle([x - 6, y + 96, x + 116, y + 104], fill=p["accent"])
    d.rectangle([740, 760, 860, 860], fill=p["wood"])
    # palmiers
    for px, hgt in ((200, 520), (1400, 560), (1520, 440)):
        d.line([(px, 860), (px + 20, 860 - hgt)], fill=(120, 92, 64), width=18)
        top = 860 - hgt
        for a in [(-160, -110), (-120, -60), (-70, -20), (-30, 20), (10, 60)]:
            d.pieslice([px - 150, top - 80, px + 190, top + 80], a[0], a[1], fill=(52, 120, 76))
    return im

SCENES = [("facade", facade), ("salon", salon), ("chambre", chambre), ("cuisine", cuisine), ("salle-de-bain", sdb)]

def label(im):
    d = ImageDraw.Draw(im, "RGBA")
    f = font(26)
    txt = "Photo d'illustration"
    tw = d.textlength(txt, font=f)
    d.rounded_rectangle([W - tw - 70, H - 78, W - 30, H - 30], 24, fill=(0, 0, 0, 120))
    d.text((W - tw - 50, H - 70), txt, font=f, fill=(255, 255, 255, 235))
    return im

for i, p in enumerate(PALETTES):
    for name, fn in SCENES:
        im = fn(p).filter(ImageFilter.SMOOTH)
        label(im).save(os.path.join(OUT, f"apt{i+1}-{name}.jpg"), quality=84)
print("ok", len(os.listdir(OUT)))
