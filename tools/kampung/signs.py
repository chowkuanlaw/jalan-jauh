"""Paint Malaysian shop signs over the Italian ones in the village atlas.
Usage: python3 signs.py <original villages.webp> <overpass.ttf> <output.webp>
Each cell is 384 px and gets stretched over a board, so text is drawn at the
board's real proportions first and squeezed into the square afterwards."""
import sys
import numpy as np
from PIL import Image,ImageDraw,ImageFont
src,face,out=sys.argv[1:4]
CJK='/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc'
atlas=np.array(Image.open(src).convert('RGBA'))
rng=np.random.default_rng(7)
def font(size,w=800,cjk=False):
    if cjk:return ImageFont.truetype(CJK,size,index=2)
    f=ImageFont.truetype(face,size);f.set_variation_by_axes([w]);return f
def fit(d,text,box,colour,w=800,cjk=False):
    x0,y0,x1,y1=box;s=int((y1-y0)*1.25)
    while True:
        f=font(s,w,cjk);b=d.textbbox((0,0),text,font=f)
        if b[2]-b[0]<=x1-x0 and b[3]-b[1]<=y1-y0:break
        s-=2
    d.text(((x0+x1-b[0]-b[2])/2,(y0+y1-b[1]-b[3])/2),text,font=f,fill=colour)
def put(cell,im,alpha=None):
    r,c=divmod(cell,8);y,x=r*384,c*384
    a=np.asarray(im.convert('RGB').resize((384,384),Image.LANCZOS)).astype(float)
    # Sun-faded paint and rain marks, so the boards sit with the older walls.
    low=np.asarray(Image.fromarray((rng.random((9,9))*255).astype('uint8')).resize((384,384),Image.BICUBIC)).astype(float)/255
    a=a*(.86+.16*low[...,None])+rng.normal(0,2.4,(384,384,1))
    atlas[y:y+384,x:x+384,:3]=np.clip(a,0,255)
    if alpha is not None:atlas[y:y+384,x:x+384,3]=alpha
def board(cell,aspect,bg,main,colour,small=None,cjk=None,band=None,edge=None):
    H=420;W=int(H*aspect);im=Image.new('RGB',(W,H),bg);d=ImageDraw.Draw(im)
    if band:d.rectangle((0,H*.74,W,H),fill=band)
    if edge:d.rectangle((9,9,W-10,H-10),outline=edge,width=9)
    left=.05*W
    if cjk:
        fit(d,cjk,(.045*W,.16*H,.30*W,.70*H if small else .84*H),colour,cjk=True);left=.33*W
    fit(d,main,(left,.14*H,.95*W,.66*H if small else .86*H),colour)
    if small:fit(d,small,(left,.77*H,.95*W,.93*H),'#ffffff' if band else colour,600)
    put(cell,im)
A=4.6
Y,R,W_,B,G='#ffd21f','#b3151b','#f6f3ea','#123f86','#0c6a3c'
board(24,A,'#8c1218','KEDAI KOPI MUARA',Y,'Kopi, teh dan roti bakar',edge=Y)
board(25,A,W_,'CENDOL & ROJAK',G,'Sejuk dan segar',band=G)
board(26,A,B,'PASAR MINI SENJA',W_,'Buka setiap hari',band=R)
board(27,A,'#5b1f1a','HOTEL MUARA',Y,'Bilik bersih, harga berpatutan')
board(28,A,W_,'KEDAI BUNGA MELATI','#a0286a','Gubahan bunga segar',band='#a0286a')
board(29,A,Y,'NASI KANDAR SELERA',R,'Kari kepala ikan, mamak 24 jam',band=G)
board(30,A,'#16181c','BENGKEL MOTOR AH SENG',Y,'Servis, tayar dan bateri',band=R)
board(31,A,G,'RESTORAN LEMBAH',W_,'Masakan kampung',edge=W_)
board(32,A,W_,'KOPITIAM BERSATU',R,'Sejak 1932',cjk='咖啡',band=R)
board(33,A,'#e8dcc0','RUMAH TUMPANGAN','#3b2a1c','Bilik untuk disewa',edge='#3b2a1c')
board(34,A,'#0f5b86','KEDAI BUKU ILMU',W_,'Buku, alat tulis, fotostat',band=Y and '#d1441b')
board(35,A,'#3c2716','WARUNG STELLA',Y,None)
board(36,A,R,'KEDAI RUNCIT PAK DIN',W_,'Beras, telur, minyak dan gas',band=B)
board(37,A,'#3c2716','HOMESTAY BUKIT',W_,None,edge='#c9a15a')
board(38,A,Y,'KEDAI KAIN DEVI','#7a1558','Sari, kain ela dan jahitan',band='#7a1558')
board(39,A,B,'KEDAI BASIKAL',W_,'Baru, terpakai dan baiki',cjk='脚车',band=Y and '#c8202a')
board(40,3.9,Y,'SELAMAT DATANG','#7a1218',None,edge='#7a1218')
board(56,3.9,Y,'KAMPUNG MUARA','#7a1218',None,edge='#7a1218')
board(45,3.9,Y,'JUMPA LAGI','#7a1218',None,edge='#7a1218')
board(55,4.6,G,'SURAU KAMPUNG',W_,None,edge='#d9b24a')
# Daily menu board
im=Image.new('RGB',(480,680),'#1d2521');d=ImageDraw.Draw(im);d.rectangle((14,14,465,665),outline='#d8d6c8',width=5)
fit(d,'Hari ini',(70,40,410,130),'#ffe08a',700)
for i,(a,b) in enumerate((('Nasi lemak','2.50'),('Roti canai','1.80'),('Mee goreng','7.00'),('Laksa','8.00'),('Teh tarik','2.20'))):
    f=font(46,500);d.text((46,176+i*92),a,font=f,fill='#efeee4');w=d.textlength(b,font=f);d.text((434-w,176+i*92),b,font=f,fill='#efeee4')
put(41,im)
# Year plaque and round coffee sign
im=Image.new('RGB',(384,384),'#d8cfb8');d=ImageDraw.Draw(im);d.rectangle((20,20,363,363),outline='#7d6b4c',width=12);fit(d,'1928',(50,90,334,294),'#5a4a30',800);put(42,im)
im=Image.new('RGB',(384,384),'#7c1318');d=ImageDraw.Draw(im);d.ellipse((12,12,371,371),fill='#f4ead2',outline=Y,width=12);fit(d,'KOPI O',(60,110,324,274),'#7c1318');put(44,im)
# Shop glass said APERTO. Patch the word on a strip of the same dark glass.
r,c=divmod(11,8);y,x=r*384,c*384;q=atlas[y:y+384,x:x+384]
patch=Image.fromarray(q[132:172,96:290,:3].copy());d=ImageDraw.Draw(patch);d.rectangle((0,0,194,40),fill=(33,35,48));fit(d,'BUKA',(50,8,144,32),'#f0e6c4');q[132:172,96:290,:3]=np.asarray(patch)
# Geometric screen for the prayer hall, glass between timber lattice.
S=768;im=Image.new('L',(S,S),0);d=ImageDraw.Draw(im)
import math
n=4;s=S/n
for i in range(-1,n+1):
    for j in range(-1,n+1):
        cx,cy=(i+.5)*s,(j+.5)*s
        for rot in (0,math.pi/4):
            p=[(cx+s*.5*math.cos(rot+k*math.pi/2+math.pi/4),cy+s*.5*math.sin(rot+k*math.pi/2+math.pi/4)) for k in range(5)]
            d.line(p,fill=255,width=17,joint='curve')
        d.line((cx-s/2,cy-s/2,cx+s/2,cy-s/2),fill=255,width=13);d.line((cx-s/2,cy-s/2,cx-s/2,cy+s/2),fill=255,width=13)
d.rectangle((0,0,S-1,S-1),outline=255,width=30)
m=np.asarray(im.resize((384,384),Image.LANCZOS)).astype(float)/255
r,c=divmod(15,8);y,x=r*384,c*384;q=atlas[y:y+384,x:x+384]
g=np.stack([18+20*m*0,44+0*m,46+0*m],-1);q[...,:3]=np.clip(g*(1-m[...,None])+np.array([222,206,160])*m[...,None],0,255)
g9=atlas[384:768,384:768,3];lo=int(np.percentile(g9,5));print('glass alpha',lo,g9.max())
q[...,3]=np.clip(lo+(255-lo)*m,0,255)
Image.fromarray(atlas).save(out,quality=90,method=5,exact=True)
Image.fromarray(atlas[...,:3]).resize((1536,1536)).save('/tmp/atlas.jpg',quality=85)
