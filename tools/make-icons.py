# python tools/make-icons.py (needs Pillow): draws the logo into icons/ and index.html
import re
from pathlib import Path
from PIL import Image, ImageDraw
root = Path(__file__).resolve().parent.parent
BLUE, WHITE = "#004296", "#ffffff"
# 512 box, lens centre 218,218. One page as cubic curves; the other is its mirror image.
PAGE = [(207, 182), [(187, 162), (155, 155), (120, 157)], (120, 265), [(155, 263), (187, 270), (207, 290)]]
mirror = lambda p: (436 - p[0], p[1])
def path(pts):
    out = "M%g %g" % pts[0]
    for p in pts[1:]: out += "C" + " ".join("%g %g" % q for q in p) if isinstance(p, list) else "L%g %g" % p
    return out + "Z"
RIGHT = [[mirror(q) for q in p] if isinstance(p, list) else mirror(p) for p in PAGE]
BOOK = path(PAGE) + path(RIGHT)
def shapes(ink): return f'<path d="M330 330L450 450" stroke="{ink}" stroke-width="76"/><circle cx="218" cy="218" r="164" fill="none" stroke="{ink}" stroke-width="42"/><path fill="{ink}" d="{BOOK}"/>'
def flat(pts):
    out = [pts[0]]
    for p in pts[1:]:
        if not isinstance(p, list): out.append(p); continue
        a, (b, c, d) = out[-1], p
        for i in range(1, 25):
            t = i / 24; u = 1 - t
            out.append(tuple(u**3*a[k] + 3*u*u*t*b[k] + 3*u*t*t*c[k] + t**3*d[k] for k in (0, 1)))
    return out
def png(name, size, scale, shift):
    n = 2048; f = n / 512; im = Image.new("RGB", (n, n), BLUE); d = ImageDraw.Draw(im)
    at = lambda p: ((p[0] * scale + shift) * f, (p[1] * scale + shift) * f)
    w = 38 / 2 ** .5
    d.polygon([at(p) for p in ((330 + w, 330 - w), (450 + w, 450 - w), (450 - w, 450 + w), (330 - w, 330 + w))], fill=WHITE)
    for r, c in ((185, WHITE), (143, BLUE)): d.ellipse([at((218 - r, 218 - r)), at((218 + r, 218 + r))], fill=c)
    for page in (PAGE, RIGHT): d.polygon([at(p) for p in flat(page)], fill=WHITE)
    im.resize((size, size), Image.LANCZOS).save(root / "icons" / name, optimize=True)
(root / "icons/icon.svg").write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="{BLUE}"/><g transform="translate(42 42) scale(0.86)">{shapes(WHITE)}</g></svg>\n', encoding="utf8", newline="\n")
png("icon-512.png", 512, .86, 42); png("icon-192.png", 192, .86, 42); png("apple-touch-icon.png", 180, .86, 42); png("icon-maskable-512.png", 512, .66, 92)
p = root / "index.html"; s = p.read_bytes().decode("utf8")
s, n = re.subn(r'(<symbol id="emblem"[^>]*>).*?(</symbol>)', lambda m: m[1] + shapes("currentColor") + m[2], s, flags=re.S); assert n == 1
p.write_bytes(s.encode("utf8"))
