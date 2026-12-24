"""Draws the Malaysian leaf sprays into the plant atlas (cells 0-5).

python3 tools/hutan/daun.py <original botany.webp> <output.png>
The other cells (ferns, grasses, flowers, litter) are left as they were.
"""
import sys, math, random
import numpy as np, cv2, cairocffi as cairo

S = 512
def canvas():
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, S, S)
    c = cairo.Context(s); c.set_line_cap(cairo.LINE_CAP_ROUND)
    # keep a clear margin so neighbouring cells never bleed together
    c.translate(256, 512); c.scale(.93, .93); c.translate(-256, -512)
    return s, c

def leaf(c, x, y, a, L, W, col, tip=.62, fold=.8):
    """One blade from (x,y) along angle a (0 = up). Two tones either side of the midrib."""
    c.save(); c.translate(x, y); c.rotate(a)
    for s, k in ((-1, 1.), (1, fold)):
        c.move_to(0, 0)
        c.curve_to(s*W*.62, -L*.12, s*W*.72, -L*tip, 0, -L)
        c.line_to(0, 0)
        c.set_source_rgb(*[min(1, v*k) for v in col]); c.fill()
    c.move_to(0, 0); c.line_to(0, -L*.93)
    c.set_source_rgba(*[min(1, v*1.32+.03) for v in col], .8); c.set_line_width(max(1.2, W*.05)); c.stroke()
    c.restore()

def tone(rng, base, spread=.17, young=.08, red=.0):
    k = 1 + rng.uniform(-spread, spread)
    r, g, b = [v*k*1.2/255 for v in base]
    if rng.random() < young: r, g, b = r*1.42, g*1.2, b*.9
    if rng.random() < red: r, g, b = g*1.15, g*.62, b*.8
    return r, g, b

def bezier(p, t):
    a, b, c = p
    x = (1-t)**2*a[0]+2*t*(1-t)*b[0]+t*t*c[0]; y = (1-t)**2*a[1]+2*t*(1-t)*b[1]+t*t*c[1]
    dx = 2*(1-t)*(b[0]-a[0])+2*t*(c[0]-b[0]); dy = 2*(1-t)*(b[1]-a[1])+2*t*(c[1]-b[1])
    return x, y, math.atan2(dx, -dy)

def stem(c, p, w0, w1, col):
    c.set_source_rgb(*[v/255 for v in col])
    for i in range(24):
        a, b = bezier(p, i/24), bezier(p, (i+1)/24)
        c.move_to(*a[:2]); c.line_to(*b[:2]); c.set_line_width(w0+(w1-w0)*i/24); c.stroke()

def spray(seed, base, L, W, twigs, per, tip=.62, young=.1, red=0., angle=.95, rosette=False, bark=(92, 74, 52)):
    rng = random.Random(seed); s, c = canvas()
    main = ((256, 512), (256+rng.uniform(-22, 22), 300), (256+rng.uniform(-14, 14), 96))
    stem(c, main, 8, 3, bark)
    jobs = []
    for i in range(twigs):
        t = .24+.7*i/(twigs-1); side = 1 if i % 2 else -1
        x, y, a = bezier(main, t)
        r = (208*(1-.55*t))*rng.uniform(.82, 1.08)
        aa = a+side*(angle*(1-.35*t)+rng.uniform(-.12, .12))
        ex, ey = x+math.sin(aa)*r, y-math.cos(aa)*r
        tw = ((x, y), (x+math.sin(aa+side*.2)*r*.5, y-math.cos(aa+side*.2)*r*.5), (ex, ey))
        stem(c, tw, 4, 1.8, bark); jobs.append((tw, per))
    jobs.append((((main[1][0], 300), (main[1][0], 200), main[2]), per))
    for tw, n in jobs:
        if rosette:
            x, y, a = bezier(tw, 1)
            for k in range(n):
                q = (k/(n-1)-.5)*4.6
                leaf(c, x, y, a+q, L*rng.uniform(.8, 1.08)*(1-.12*abs(q)/2), W*rng.uniform(.9, 1.1), tone(rng, base, .16, young, red), tip)
            continue
        for k in range(n):
            t = .16+.84*k/(n-1); x, y, a = bezier(tw, t); side = 1 if k % 2 else -1
            q = 0 if k == n-1 else side*rng.uniform(.62, 1.02)
            leaf(c, x, y, a+q, L*rng.uniform(.8, 1.12), W*rng.uniform(.85, 1.12), tone(rng, base, .19, young, red), tip, rng.uniform(.74, .9))
    return s

def bamboo():
    rng = random.Random(77); s, c = canvas()
    main = ((256, 512), (246, 300), (262, 70)); cane = (128, 138, 62)
    stem(c, main, 6, 2, cane)
    for i in range(13):
        t = .1+.88*i/12; x, y, a = bezier(main, t); side = 1 if i % 2 else -1
        aa = a+side*(1.02-.45*t); r = 122*(1-.45*t)*rng.uniform(.8, 1.1)
        ex, ey = x+math.sin(aa)*r, y-math.cos(aa)*r
        stem(c, ((x, y), ((x+ex)/2, (y+ey)/2-8), (ex, ey)), 2.6, 1.3, cane)
        for k in range(6):
            u = .3+.7*k/5; px, py = x+(ex-x)*u, y+(ey-y)*u
            q = (k/5-.5)*1.9+rng.uniform(-.2, .2)
            # blades hang: turn every one a little towards the ground
            ang = aa+q; ang += side*.36
            leaf(c, px, py, ang, rng.uniform(74, 112), rng.uniform(12, 17), tone(rng, (92, 122, 50), .2, .07), .45, .82)
    return s

def frond():
    """A full pinnate palm frond. The mesh folds it along the rachis."""
    rng = random.Random(9); s, c = canvas(); n = 62
    for side in (-1, 1):
        for i in range(n):
            t = .07+.92*(i+rng.uniform(-.3, .3))/n; y = 508-t*492
            L = 246*min(1, (.36+2.7*t))*(1 if t < .5 else 1-((t-.5)/.5)**2*.72)*rng.uniform(.86, 1.03)
            a = side*(1.22-.62*t**2+rng.uniform(-.07, .07))
            leaf(c, 256+side*2, y, a, min(L, 244/max(.2, math.sin(abs(a)))), 15.5, tone(rng, (84, 110, 48), .19, .045), .38, .8)
    c.move_to(256, 512); c.line_to(256, 22); c.set_source_rgb(.56, .55, .27); c.set_line_width(7); c.stroke()
    return s

def bgra(s):
    a = np.frombuffer(s.get_data(), np.uint8).reshape(S, S, 4).copy()
    al = a[..., 3:].astype(np.float32); rgb = np.where(al > 0, a[..., :3]*255./np.maximum(al, 1), 0)
    solid = a[..., 3] > 150
    # carry the nearest leaf colour outwards so that small mips keep the hue
    _, lab = cv2.distanceTransformWithLabels((~solid).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    ys, xs = np.nonzero(solid); table = np.zeros((lab.max()+1, 3), np.float32); table[lab[ys, xs]] = rgb[ys, xs]
    out = np.where(solid[..., None], rgb, table[lab])
    return np.dstack([np.clip(out, 0, 255).astype(np.uint8), a[..., 3]])

if __name__ == '__main__':
    im = cv2.imread(sys.argv[1], -1)
    cells = [
        spray(3, (72, 98, 40), 82, 38, 9, 8, .58, .13),                          # meranti
        spray(8, (84, 108, 42), 98, 56, 8, 9, .8, .08, 0, rosette=True),        # ketapang
        bamboo(),
        spray(21, (82, 106, 44), 50, 25, 13, 12, .6, .12),                       # small-leaved canopy trees
        spray(34, (56, 82, 40), 88, 36, 9, 9, .55, .09),                         # deep forest
        frond()]
    for i, s in enumerate(cells):
        y, x = i//4*S, i % 4*S
        im[y:y+S, x:x+S] = bgra(s)
    cv2.imwrite(sys.argv[2], im)
