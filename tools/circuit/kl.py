"""Draws the night highway loop round Kuala Lumpur and writes src/kota.js.
python3 tools/circuit/kl.py src/kota.js
The layout is our own invention, loosely after the city's ring road.
"""
import sys,json,numpy as np
from scipy.interpolate import splprep,splev,PchipInterpolator
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree
# Corners of the loop in metres with the radius of each bend. Clockwise, first one on the start straight.
P=[(0,0,0),(0,760,95),(330,900,170),(520,560,120),(820,640,110),(900,120,150),(620,-120,85),(700,-560,130),(250,-790,150),(-60,-560,90),(-330,-700,110),(-560,-330,170),(-420,80,120),(-240,-150,75),(0,-330,95)]
def arc(points):
    out=[];n=len(points)
    for i,(x,y,r) in enumerate(points):
        p=np.array([x,y],float)
        if r==0:out.append(p);continue
        a=np.array(points[i-1][:2],float)-p;b=np.array(points[(i+1)%n][:2],float)-p
        la,lb=np.hypot(*a),np.hypot(*b);a/=la;b/=lb
        ang=np.arccos(np.clip(a@b,-1,1));t=min(r/np.tan(ang/2),la*.48,lb*.48);R=t*np.tan(ang/2)
        c=p+(a+b)/np.hypot(*(a+b))*R/np.sin(ang/2);s=p+a*t-c;e=p+b*t-c
        t0=np.arctan2(s[1],s[0]);d=(np.arctan2(e[1],e[0])-t0+np.pi)%(2*np.pi)-np.pi
        for f in np.linspace(0,1,24):out.append(c+R*np.array([np.cos(t0+d*f),np.sin(t0+d*f)]))
    return np.array(out)
q=arc(P);q=np.vstack([q,q[:1]])
d=np.r_[0,np.cumsum(np.hypot(*np.diff(q,axis=0).T))];LAP=int(round(d[-1]))
g=np.linspace(0,d[-1],LAP*4,endpoint=False);c=np.c_[np.interp(g,d,q[:,0]),np.interp(g,d,q[:,1])]
c=gaussian_filter1d(c,26*4,axis=0,mode='wrap')
def even(c,n):
    p=np.vstack([c,c[:1]]);d=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))];g=np.linspace(0,d[-1],n,endpoint=False)
    return np.c_[np.interp(g,d,p[:,0]),np.interp(g,d,p[:,1])],d[-1]
_,L=even(c,10);LAP=int(round(L));c,_=even(c,LAP);c=c-c[0]
t=np.roll(c,-1,0)-np.roll(c,1,0);t/=np.hypot(*t.T)[:,None];right=np.c_[t[:,1],-t[:,0]]
h=np.unwrap(np.arctan2(t[:,0],t[:,1]));turn=gaussian_filter1d(np.gradient(np.r_[h,h[0]+2*np.pi*np.round((h[-1]-h[0])/(2*np.pi))])[:LAP],4,mode='wrap')
W=np.full(LAP,7.2)
# Racing line: let an elastic band pull itself straight inside the road.
off=np.zeros(LAP)
for k in (48,24,12,6):
    for _ in range(1500):
        p=c+right*off[:,None];m=(np.roll(p,k,0)+np.roll(p,-k,0))/2
        off=np.clip(off+.5*((m-p)*right).sum(1),-W+1.9,W-1.9)
off=np.clip(gaussian_filter1d(off,9,mode='wrap'),-W+1.9,W-1.9)
wall=W+1.75
x=np.array([0,500,900,1400,2000,2600,3200,3800,4400,5000,LAP-400]);y=np.array([0,1.5,4,-1,3,7,2,-2,4,2,0]);X=np.r_[x-LAP,x,x+LAP];Y=np.r_[y,y,y]
z=gaussian_filter1d(PchipInterpolator(X,Y)(np.arange(LAP)),60,mode='wrap')
tree=cKDTree(c);close=min(min((np.hypot(*(c[m]-c[j])) for m in tree.query_ball_point(c[j],120) if min((m-j)%LAP,(j-m)%LAP)>220),default=999) for j in range(0,LAP,5))
print('lap',LAP,'radius',1/np.abs(turn).max(),'grade',np.abs(np.gradient(z)).max(),'closest pass',close,'box',c.min(0),c.max(0),'turns',(h[-1]-h[0])/6.2832)
def pack(a,s):
    v=np.round(np.asarray(a)*s).astype(int);return [int(v[0])]+[int(b) for b in np.diff(v)]
data=dict(lap=LAP,x=pack(c[:,0],100),y=pack(c[:,1],100),r=pack(W[::4],100),l=pack(W[::4],100),line=pack(off[::2],100),wr=pack(wall[::4],10),wl=pack(wall[::4],10),z=pack(z[::4],100))
open(sys.argv[1],'w').write("// Kota: a night highway loop through Kuala Lumpur. Made by tools/circuit/kl.py,\n// do not edit by hand. The layout is our own.\nexport default "+json.dumps(data,separators=(',',':'))+'\n')
if len(sys.argv)>2:
    import cv2
    im=np.full((900,900,3),30,np.uint8);S=.45;f=lambda p:(int((p[0]+950)*S),int(850-(p[1]+950)*S))
    for j in range(LAP):cv2.circle(im,f(c[j]),2,(150,150,150),-1);cv2.circle(im,f(c[j]+right[j]*off[j]),0,(0,140,255),-1)
    for j in range(0,LAP,250):cv2.putText(im,str(j),f(c[j]),0,.4,(255,255,255),1)
    cv2.imwrite(sys.argv[2],im)
