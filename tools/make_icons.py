"""Generate app icons: two playing cards (Ace of spades, King of hearts) fanned on green felt. Run: python3 tools/make_icons.py"""
from PIL import Image, ImageDraw, ImageFont
import os

SS = 4
FELT = (22, 110, 72, 255)
FELT_EDGE = (14, 74, 48, 255)
CARD = (250, 250, 248, 255)
SPADE = (27, 31, 29, 255)
HEART = (216, 58, 58, 255)
OUT = os.path.join(os.path.dirname(__file__), "..", "icons")
FONTS = ["/System/Library/Fonts/SFNS.ttf", "/System/Library/Fonts/Helvetica.ttc", "/Library/Fonts/Arial Unicode.ttf"]
SYM = ["/System/Library/Fonts/Apple Symbols.ttf", "/Library/Fonts/Arial Unicode.ttf", "/System/Library/Fonts/Supplemental/Arial Unicode.ttf"]


def font(paths, size):
    for p in paths:
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except OSError:
                pass
    return ImageFont.load_default()


def card(px, rank, suit, color, big=True):
    w, h = int(px * 0.36), int(px * 0.5)
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([0, 0, w - 1, h - 1], radius=int(w * 0.11), fill=CARD)
    f = font(FONTS, int(h * 0.24))
    s_small = font(SYM, int(h * 0.2))
    s_big = font(SYM, int(h * 0.5))
    d.text((w * 0.2, h * 0.15), rank, font=f, fill=color, anchor="mm")
    d.text((w * 0.2, h * 0.34), suit, font=s_small, fill=color, anchor="mm")
    if big:
        d.text((w * 0.58, h * 0.6), suit, font=s_big, fill=color, anchor="mm")
    return img


def icon(size):
    px = size * SS
    img = Image.new("RGBA", (px, px), FELT_EDGE)
    d = ImageDraw.Draw(img)
    r = px * 0.62
    for k in range(40):  # soft radial felt
        t = k / 40
        rr = r * (1 - t) + px * 0.2 * t
        c = tuple(int(FELT_EDGE[i] + (FELT[i] - FELT_EDGE[i]) * t) for i in range(3)) + (255,)
        d.ellipse([px / 2 - rr, px * 0.46 - rr, px / 2 + rr, px * 0.46 + rr], fill=c)
    for rank, suit, color, ang, dx in (("A", "♠", SPADE, 13, -0.1), ("K", "♥", HEART, -11, 0.1)):
        c = card(px, rank, suit, color, big=rank == "K")
        shadow = Image.new("RGBA", c.size, (0, 0, 0, 90))
        shadow.putalpha(c.split()[3].point(lambda a: 70 if a else 0))
        for layer, off in ((shadow, px * 0.012), (c, 0)):
            rot = layer.rotate(ang, resample=Image.BICUBIC, expand=True)
            x = int(px / 2 + dx * px - rot.width / 2 + off)
            y = int(px * 0.5 - rot.height / 2 + off)
            img.alpha_composite(rot, (x, y))
    return img.convert("RGB").resize((size, size), Image.LANCZOS)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for s in (180, 192, 512):
        p = os.path.join(OUT, f"icon-{s}.png")
        icon(s).save(p, "PNG", optimize=True)
        print("wrote", p)
