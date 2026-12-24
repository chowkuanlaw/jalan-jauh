"""Repaints cells of the island and lighthouse sheets.
python3 tools/istana/atlas.py <original forte png> <original stella png> <kelapa.png> <siluet-1.png>"""
import sys, os, math
import numpy as np, cv2, cairocffi as cairo
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'hutan'))
from atlas import tile, save
def surf(s):
    q = cairo.ImageSurface(cairo.FORMAT_ARGB32, s, s); return q, cairo.Context(q)
def arr(q, s): return np.frombuffer(q.get_data(), np.uint8).reshape(s, s, 4).copy()
def grain(im, seed, k=9):
    r = np.random.default_rng(seed); n = cv2.GaussianBlur(r.normal(0, 1, im.shape[:2]).astype(np.float32), (1, 0), 1) if 0 else cv2.blur(r.normal(0, k*3, im.shape[:2]).astype(np.float32), (3, 9))
    return np.clip(im+n[..., None], 0, 255)
def rgb(c, h, k=1): c.set_source_rgb(*[min(1, int(h[i:i+2], 16)/255*k) for i in (0, 2, 4)])

def window():
    """Tall Malay casement: louvred leaves, glass between, carved fanlight."""
    s = 384; q, c = surf(s); g, m = surf(s)
    def box(x, y, w, h, col, k=1): rgb(c, col, k); c.rectangle(x, y, w, h); c.fill()
    box(0, 0, s, s, 'c9973f'); box(14, 12, s-28, s-24, '4a2c1c')
    box(24, 104, s-48, s-128, '22303a')
    for i in range(4):
        for j in range(3): box(136+i*28+2, 110+j*80, 25, 76, ['5d7480', '4c626e', '6b8390'][(i+j) % 3])
    m.set_source_rgb(1, 1, 1); m.rectangle(136, 108, 112, 240); m.fill()
    for x in (26, 250):
        box(x, 106, 108, 250, '2c6152')
        for y in range(118, 344, 13): box(x+10, y, 88, 9, '3f8a72', 1); box(x+10, y+7, 88, 3, '173c33')
        box(x+51, 112, 6, 236, '2c6152')
    box(18, 92, s-36, 14, 'd8a94c')
    # fanlight: sun rays over a dark ground
    c.save(); c.rectangle(24, 20, s-48, 72); c.clip(); box(24, 20, s-48, 72, '2a1a12')
    for i in range(13):
        a = math.pi*(i+.5)/13; rgb(c, 'e2b659'); c.set_line_width(9); c.move_to(192, 98); c.line_to(192+190*math.cos(a), 98-120*math.sin(a)); c.stroke()
    rgb(c, 'e2b659'); c.arc(192, 98, 34, 0, 7); c.fill(); c.restore()
    im = grain(arr(q, s)[..., :3].astype(np.float32), 3); gl = arr(g, s)[..., 0] > 0
    return np.dstack([im, np.where(gl, 232, 76)]).astype(np.uint8)
def panel():
    """Pierced ventilation panel with a repeated leaf motif, lit from inside."""
    s = 384; q, c = surf(s); g, m = surf(s); rgb(c, 'b9853a'); c.paint(); rgb(c, '5a3821'); c.rectangle(18, 18, 348, 348); c.fill()
    for i in range(4):
        for j in range(4):
            x, y = 62+i*86.7, 62+j*86.7
            for ctx, col in ((c, '3b4650'), (m, 'ffffff')):
                rgb(ctx, col)
                for k in range(4):
                    a = k*math.pi/2+math.pi/4; ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.move_to(6, 0); ctx.curve_to(16, -17, 34, -10, 42, 0); ctx.curve_to(34, 10, 16, 17, 6, 0); ctx.fill(); ctx.restore()
            rgb(c, 'e0b050'); c.arc(x, y, 7, 0, 7); c.fill()
    im = grain(arr(q, s)[..., :3].astype(np.float32), 5); return np.dstack([im, np.where(arr(g, s)[..., 0] > 0, 226, 74)]).astype(np.uint8)
def banner():
    """Plain royal yellow with an invented five-petalled flower."""
    s = 384; q, c = surf(s); rgb(c, 'f2bd22'); c.paint(); rgb(c, 'fff3cf'); c.set_line_width(9); c.rectangle(20, 20, 344, 344); c.stroke()
    for k in range(5):
        a = -math.pi/2+k*2*math.pi/5; c.save(); c.translate(192, 192); c.rotate(a); rgb(c, 'b3201f'); c.move_to(10, 0); c.curve_to(40, -62, 118, -50, 124, 0); c.curve_to(118, 50, 40, 62, 10, 0); c.fill(); rgb(c, '8a1518'); c.set_line_width(5); c.move_to(18, 0); c.line_to(92, 0); c.stroke(); c.restore()
    rgb(c, 'fff3cf'); c.arc(192, 192, 24, 0, 7); c.fill(); rgb(c, 'd9962a'); c.arc(192, 192, 12, 0, 7); c.fill()
    return np.dstack([grain(arr(q, s)[..., :3].astype(np.float32), 8, 4), np.full((s, s), 76)]).astype(np.uint8)
def text(c, t, y, size, w, weight=1, family='Gelasio'):
    c.select_font_face(family, cairo.FONT_SLANT_NORMAL, weight); c.set_font_size(size); e = c.text_extents(t)
    if e[2] > w: size *= w/e[2]; c.set_font_size(size); e = c.text_extents(t)
    c.move_to(256-e[2]/2-e[0], y); c.show_text(t)
def star(c, x, y, r):
    for k in range(8):
        a = k*math.pi/4; R = r if k % 2 == 0 else r*.55; c.move_to(x+R*math.sin(a), y-R*math.cos(a)); c.line_to(x+r*.16*math.sin(a+.6), y-r*.16*math.cos(a+.6)); c.line_to(x+r*.16*math.sin(a-.6), y-r*.16*math.cos(a-.6)); c.close_path()
    c.fill()
def sign():
    q, c = surf(512); rgb(c, '0e434e'); c.paint(); rgb(c, 'ead08a'); c.set_line_width(5); c.rectangle(12, 12, 488, 488); c.stroke(); c.set_line_width(2); c.rectangle(24, 24, 464, 464); c.stroke()
    star(c, 256, 92, 46); c.set_line_width(3)
    for a, b in ((70, 190), (322, 442)): c.move_to(a, 92); c.line_to(b, 92); c.stroke()
    rgb(c, 'f7f1dc'); text(c, 'TANJUNG', 222, 92, 430); text(c, 'SENJA', 306, 92, 430); rgb(c, 'ead08a'); text(c, '24 KM', 382, 42, 200); text(c, 'RUMAH API', 446, 40, 300, 0)
    return arr(q, 512)
def plaque():
    q, c = surf(512); rgb(c, 'f6f0de'); c.paint(); rgb(c, '15404a'); c.set_line_width(9); c.rectangle(16, 16, 480, 480); c.stroke()
    text(c, 'RUMAH API', 180, 100, 420); text(c, 'TANJUNG SENJA', 300, 80, 420); text(c, '1891', 410, 64, 220); return arr(q, 512)
if __name__ == '__main__':
    fo, st, palm, tree = [cv2.imread(f, -1) for f in sys.argv[1:3]]+sys.argv[3:5]
    def put(im, k, cell, s): im[k//4*s:k//4*s+s, k % 4*s:k % 4*s+s] = cell
    pad = lambda f: cv2.copyMakeBorder(tile(f, 372), 6, 6, 6, 6, cv2.BORDER_REPLICATE)
    put(fo, 8, window(), 384); put(fo, 9, panel(), 384); put(fo, 12, banner(), 384); put(fo, 13, pad(palm), 384); put(fo, 14, pad(tree), 384)
    put(st, 9, sign(), 512); put(st, 14, plaque(), 512)
    save('forte', fo, 92); save('stella', st, 92)
