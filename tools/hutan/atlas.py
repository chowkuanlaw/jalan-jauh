"""Packs the photographed trees.

python3 tools/hutan/atlas.py <leaf atlas png> <directory of kad-*.png, siluet-*.png>
Writes public/surface/treeline.webp and botany.webp, and prints the clip
profile used by the card shader in vegetation.js.
"""
import sys, os
import numpy as np, cv2
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'surface')

def tile(path, size, gain=1.3):
    im = cv2.imread(path, -1).astype(np.float32); a = im[..., 3:]/255
    small = cv2.resize(np.dstack([im[..., :3]*a, a]), (size, size), interpolation=cv2.INTER_AREA)
    al = small[..., 3]; rgb = small[..., :3]/np.maximum(al, 1e-4)[..., None]
    solid = al > .3
    _, lab = cv2.distanceTransformWithLabels((~solid).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    ys, xs = np.nonzero(solid); table = np.zeros((lab.max()+1, 3), np.float32); table[lab[ys, xs]] = rgb[ys, xs]
    out = np.where(solid[..., None], rgb, table[lab])
    return np.dstack([out, np.clip(al*gain, 0, 1)*255]).clip(0, 255).astype(np.uint8)

def save(name, im, q):
    cv2.imwrite(os.path.join(root, name+'.png'), im)
    from PIL import Image
    f = os.path.join(root, name+'.png')
    Image.open(f).save(os.path.join(root, name+'.webp'), quality=q, method=6, exact=True, alpha_quality=100); os.remove(f)

if __name__ == '__main__':
    leaves, d = sys.argv[1:3]
    sheet = np.zeros((2560, 2048, 4), np.uint8); knots = [0, .15, .46, .74, 1]
    for i in range(20):
        t = cv2.copyMakeBorder(tile(f'{d}/kad-{i}.png', 506), 3, 3, 3, 3, cv2.BORDER_REPLICATE); t[[0, 1, -1, -2], :, 3] = 0
        sheet[i//4*512:i//4*512+512, i % 4*512:i % 4*512+512] = t
    for s in range(5):
        half = np.zeros(512)
        for k in range(4):
            m = sheet[s*512:s*512+512, k*512:k*512+512, 3] > 20
            x = np.abs(np.arange(512)-255.5)/255.5
            half = np.maximum(half, (m*x).max(1))
        half = half[::-1]; v = np.arange(512)/511; out = []
        for j, a in enumerate(knots):
            lo, hi = knots[max(j-1, 0)], knots[min(j+1, 4)]
            out.append(half[(v >= lo) & (v <= hi)].max())
        out = np.array(out)
        # relax every knot while the polygon still covers the silhouette
        for _ in range(300):
            for j in range(5):
                t = out.copy(); t[j] -= .004
                if (np.interp(v, knots, t) >= half+.012).all(): out = t
        print(s, 'mean', sheet[s*512:s*512+512, :512][sheet[s*512:s*512+512, :512, 3] > 200][:, 2::-1].mean(0).round(), 'profile', out.clip(0, 1).round(3))
    save('treeline', sheet, 90)
    b = cv2.imread(leaves, -1)
    for i in range(4):
        t = tile(f'{d}/siluet-{i}.png', 508); b[1536:2048, i*512:i*512+512] = cv2.copyMakeBorder(t, 2, 2, 2, 2, cv2.BORDER_REPLICATE)
    save('botany', b, 95)
