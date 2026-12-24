"""Builds the paint atlas for the rally hatchback from the model's own images.
python3 satria-skin.py <folder with sat_0..sat_5.png> <uv.bin> <out.webp> [<uv-cabin.bin> <cabin.webp>]
Every sponsor mark, maker's badge, name, number and registration is removed.
Alpha 255 marks body paint, whose colour comes from the game. Alpha 128 is trim.
"""
import sys,cv2,numpy as np
src,uv,out=sys.argv[1:4];cabin=sys.argv[4:6]
img=[cv2.imread(f'{src}/sat_{i}.png') for i in range(6)]
tri=np.fromfile(uv,np.float32).reshape(-1,7)
def cover(mat,n,tri=tri):
    m=np.zeros((n,n),np.uint8)
    for t in tri[tri[:,0]==mat]:
        p=t[1:].reshape(3,2);p=p-np.floor(p.min(0))
        cv2.fillConvexPoly(m,np.round(p*n*16).astype(np.int32),255,cv2.LINE_8,4)
    return m
body=img[0];n=2048;S=n/1400
on=cover(0,n)
hsv=cv2.cvtColor(body,cv2.COLOR_BGR2HSV)
yellow=((hsv[...,0]>17)&(hsv[...,0]<30)&(hsv[...,1]>185)&(hsv[...,2]>22)).astype(np.uint8)
# Decals, in 1400 px coordinates: x0,y0,x1,y1
marks=[(262,58,346,92),(726,58,812,92),(276,92,412,150),(678,92,816,150),(466,102,602,138),
 (396,196,506,346),(398,356,666,486),(372,506,698,612),(394,762,678,934),
 (72,438,172,800),(182,396,250,614),(180,680,252,724),(898,438,1000,800),(822,396,908,614),(812,680,886,724),
 (105,755,276,1112),(797,755,968,1112),(160,100,262,345),(808,100,912,345),
 # Black ends of the old graphic beside the lamps, bonnet edges and tail corners.
 (346,180,434,362),(638,180,744,362),(214,1155,384,1242),(680,1155,862,1242),
 (455,1118,622,1160),(330,1228,742,1276),(254,1228,328,1318),(752,1228,826,1318),(158,392,232,442),(822,392,908,442)]
region=np.zeros((n,n),np.uint8)
for x0,y0,x1,y1 in marks:region[int(y0*S):int(y1*S),int(x0*S):int(x1*S)]=1
# Rear quarter flames reach the edge of the panel, but the window rubber beside
# them must stay. Rubber is the long run next to the glass.
hole=(region>0)&(yellow==0)&(on>0)
hole=cv2.dilate(hole.astype(np.uint8),np.ones((9,9),np.uint8))&region&(on>0)
paint=((yellow>0)|(hole>0))&(on>0)
paint=cv2.morphologyEx(paint.astype(np.uint8),cv2.MORPH_OPEN,np.ones((3,3),np.uint8))
# Shade of the paint relative to a fully lit panel, bridged across the marks.
shade=body.max(2).astype(np.float32)
w=((yellow>0)&(hole==0)&(on>0)).astype(np.float32)
fill=np.zeros_like(shade);have=np.zeros_like(shade)
for r in (6,14,30,64,130):
    k=(r*2+1,r*2+1);a=cv2.blur(shade*w,k);b=cv2.blur(w,k);v=a/np.maximum(b,1e-6)
    take=(have==0)&(b>.04);fill[take]=v[take];have[take]=1
shade=np.where(hole>0,cv2.GaussianBlur(np.where(have>0,fill,190),(0,0),5),shade)
rel=np.clip(shade/200.,0,1.12)
rgba=np.zeros((n,n,4),np.uint8);rgba[...,:3]=body;rgba[...,3]=128
g=np.clip(rel*225,0,255).astype(np.uint8)
for c in range(3):rgba[...,c]=np.where(paint>0,g,rgba[...,c])
rgba[...,3]=np.where(paint>0,255,128)
# Spread edge colours outward so distant mip levels don't pick up background.
known=(on>0).astype(np.uint8);cur=rgba.astype(np.float32)
for _ in range(10):
    k=np.ones((3,3),np.float32);b=cv2.filter2D(known.astype(np.float32),-1,k,borderType=cv2.BORDER_REPLICATE);grow=(known==0)&(b>0)
    for c in range(4):
        a=cv2.filter2D(cur[...,c]*known,-1,k,borderType=cv2.BORDER_REPLICATE);cur[...,c][grow]=(a/np.maximum(b,1))[grow]
    known[grow]=1
rgba=np.clip(cur,0,255).astype(np.uint8)
# Small images: windows and mesh, lamps, wheel.
win=img[1].copy()
for x0,y0,x1,y1 in [(0,120,116,210),(270,64,398,158),(290,268,362,326)]:
    q=slice(int(y0*1.28),int(y1*1.28)),slice(int(x0*1.28),int(x1*1.28));win[q]=(47,46,46)
def tile(im,s):
    im=cv2.resize(im,(s,s),interpolation=cv2.INTER_AREA if im.shape[0]>s else cv2.INTER_CUBIC);return np.dstack([im,np.full((s,s),128,np.uint8)])
W=np.zeros((1536,2048,4),np.uint8);W[...,3]=128
W[:,:1536]=cv2.resize(rgba,(1536,1536),interpolation=cv2.INTER_AREA)
W[0:512,1536:]=tile(win,512);W[512:1024,1536:]=tile(img[2],512);W[1024:,1536:]=tile(img[4],512)
if cabin:
    # What the driver sees. The same clean panels, plus the seats, cage and dash.
    tc=np.fromfile(cabin[0],np.float32).reshape(-1,7);C=W.copy();on2=cover(0,n,tc)
    room=img[0].copy()
    # Maker's names on the wheel.
    for x0,y0,x1,y1 in [(1150,72,1194,92),(1156,94,1182,110)]:
        q=slice(int(y0*S),int(y1*S)),slice(int(x0*S),int(x1*S));room[q]=(18,20,17)
        yellow[q]=0
    room=np.dstack([room,np.full((n,n),128,np.uint8)])
    extra=(on2>0)&(cover(0,n)==0)&(yellow==0)
    # Yellow inside faces take the car's own colour as well.
    lit=np.clip(body.max(2).astype(np.float32)/200*225,0,255).astype(np.uint8)
    both=(on2>0)&(cover(0,n)==0)&(yellow>0);room[both]=np.dstack([lit,lit,lit,np.full((n,n),255,np.uint8)])[both]
    big=rgba.copy();take=extra|both;big[take]=room[take]
    known=((on2>0)|(on>0)).astype(np.uint8);cur=big.astype(np.float32)
    for _ in range(10):
        k=np.ones((3,3),np.float32);b=cv2.filter2D(known.astype(np.float32),-1,k,borderType=cv2.BORDER_REPLICATE);grow=(known==0)&(b>0)
        for c in range(4):
            v=cv2.filter2D(cur[...,c]*known,-1,k,borderType=cv2.BORDER_REPLICATE);cur[...,c][grow]=(v/np.maximum(b,1))[grow]
        known[grow]=1
    big=np.clip(cur,0,255).astype(np.uint8);big[cv2.dilate(on2,np.ones((21,21),np.uint8))==0]=(20,20,20,128)
    C[:,:1536]=cv2.resize(big,(1536,1536),interpolation=cv2.INTER_AREA)
    for m,(x,y,s) in {1:(1536,0,512),2:(1536,512,512)}.items():
        t=C[y:y+s,x:x+s];t[cv2.dilate(cover(m,s,tc),np.ones((9,9),np.uint8))==0]=(20,20,20,128)
    C[1024:,1536:]=(20,20,20,128)
    cv2.imwrite(cabin[1],C,[cv2.IMWRITE_WEBP_QUALITY,88]);cv2.imwrite('/tmp/cabin.png',C[...,:3])
# Nothing hidden inside the car is kept: engine, seats, dampers and their labels.
seen=np.zeros((1536,2048),np.uint8)
for m,(x,y,s) in {0:(0,0,1536),1:(1536,0,512),2:(1536,512,512),6:(1536,1024,512)}.items():
    c=cover(m,s);seen[y:y+s,x:x+s]|=cv2.dilate(c,np.ones((9,9),np.uint8))
W[seen==0]=(20,20,20,128)
cv2.imwrite(out,W,[cv2.IMWRITE_WEBP_QUALITY,88])
vis=W[...,:3].astype(np.float32)/255;p=(W[...,3:]>190)
cv2.imwrite('/tmp/skin.png',np.where(p,vis*np.float32([40,60,215]),vis*255).astype(np.uint8))
