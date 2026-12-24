"""Turns a surveyed circuit into src/sepang.js.
python3 build.py tracks_Sepang.csv racelines_Sepang.csv ../../src/sepang.js
Centreline, track widths and racing line: TUM Racetrack Database, LGPL-3.0,
https://github.com/TUMFTM/racetrack-database. Heights are our own estimate.
"""
import sys,json,numpy as np
from scipy.interpolate import splprep,splev,PchipInterpolator
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree
trk=np.loadtxt(sys.argv[1],delimiter=',');line=np.loadtxt(sys.argv[2],delimiter=',')
LAP=5543
def closed(xy,s,n):
    p=np.vstack([xy,xy[:1]]);t,_=splprep(p.T,s=s,per=1,k=3);u=np.linspace(0,1,60001);q=np.array(splev(u,t)).T
    d=np.r_[0,np.cumsum(np.hypot(*np.diff(q,axis=0).T))];g=np.linspace(0,d[-1],n,endpoint=False)
    return np.c_[np.interp(g,d,q[:,0]),np.interp(g,d,q[:,1])],d[-1]
# Start line at the middle of the first survey samples; scale to the official length.
c,L=closed(trk[:,:2],len(trk)*.02,LAP);k=LAP/L
print('surveyed length',L)
o=c[0].copy();c=(c-o)*k;line=(line-o)*k;src=(trk[:,:2]-o)*k
tree=cKDTree(src);_,i=tree.query(c)
wr=gaussian_filter1d(trk[i,2],8,mode='wrap')*k;wl=gaussian_filter1d(trk[i,3],8,mode='wrap')*k
t=np.roll(c,-1,0)-np.roll(c,1,0);t/=np.hypot(*t.T)[:,None];right=np.c_[t[:,1],-t[:,0]]
# Racing line as an offset to the right of the centre.
rl,_=closed(line,0,LAP*4);tr=cKDTree(rl);off=np.zeros(LAP)
for j in range(LAP):
    near=rl[tr.query_ball_point(c[j],14)];d=near-c[j];a=np.abs(d@t[j]);off[j]=(d@right[j])[a.argmin()]
off=np.clip(gaussian_filter1d(off,3,mode='wrap'),-wl+1.35,wr-1.35)
h=np.unwrap(np.arctan2(t[:,0],t[:,1]));turn=np.gradient(np.r_[h,h[:2]+np.round((h[-1]-h[0])/(2*np.pi))*2*np.pi])[:LAP]
turn=gaussian_filter1d(turn,4,mode='wrap')
print('turns',(h[-1]-h[0])/np.pi*180,'tightest radius',1/np.abs(turn).max())
# Room to the next piece of track on either side.
gap=np.full((LAP,2),200.);tt=cKDTree(c)
for j in range(LAP):
    for m in tt.query_ball_point(c[j],150):
        s=min((m-j)%LAP,(j-m)%LAP)
        if s<90:continue
        d=c[m]-c[j];a=d@right[j]
        if abs(d@t[j])<30:
            q=0 if a<0 else 1;gap[j,q]=min(gap[j,q],np.hypot(*d))
wall=np.zeros((LAP,2));edge=np.c_[wl,wr]
rad=gaussian_filter1d(np.abs(turn),30,mode='wrap')
for q,side in ((0,-1),(1,1)):
    # Outside of a bend (and the braking zone before it) gets the deep run-off.
    outward=np.maximum(0,-side*turn);deep=np.zeros(LAP)
    for a in range(-10,90,2):deep=np.maximum(deep,np.roll(outward,a)) # past the apex
    for a in range(0,70,2):deep=np.maximum(deep,np.roll(outward,-a)) # before it
    w=edge[:,q]+7+27*np.clip((deep-.002)/.009,0,1)
    inner=np.maximum(1e-6,side*turn);w=np.minimum(w,.72/gaussian_filter1d(np.maximum(inner,.0001),5,mode='wrap'))
    w=np.minimum(w,(gap[:,q])/2-5)
    # No sudden steps: open and close at no more than 1 in 4.
    for _ in range(2):
        for j in list(range(LAP))+list(range(LAP)):w[j]=min(w[j],w[j-1]+.25)
        for j in list(range(LAP-1,-1,-1))*2:w[j]=min(w[j],w[(j+1)%LAP]+.25)
    wall[:,q]=np.maximum(gaussian_filter1d(w,6,mode='wrap'),edge[:,q]+1.6)
# Heights, metres above the start line (approximate).
hs=[(0,0),(520,1),(760,-4),(950,-9),(1300,-9.5),(1700,-3),(1950,3.5),(2300,1),(2700,-4),(3050,-2.5),(3350,0),(3600,-5),(3780,-6.5),(3950,-3),(4200,1.5),(4450,-1),(4700,-3.5),(5000,-3.2),(5300,-1.6)]
x=np.array([a for a,_ in hs]+[LAP]);y=np.array([b for _,b in hs]+[0]);xx=np.r_[x[:-1]-LAP,x[:-1],x[:-1]+LAP];yy=np.r_[y[:-1]]*1.;yy=np.r_[yy,yy,yy]
z=gaussian_filter1d(PchipInterpolator(xx,yy)(np.arange(LAP)),45,mode='wrap')
print('steepest',np.abs(np.gradient(z)).max(),'wall',wall.min(0),wall.max(0),'width',(wl+wr).min(),(wl+wr).max(),'line',off.min(),off.max())
def pack(a,s):
    v=np.round(np.asarray(a)*s).astype(int);return [int(v[0])]+[int(b) for b in np.diff(v)]
data=dict(lap=LAP,x=pack(c[:,0],100),y=pack(c[:,1],100),r=pack(wr[::4],100),l=pack(wl[::4],100),line=pack(off[::2],100),wr=pack(wall[::4,1],10),wl=pack(wall[::4,0],10),z=pack(z[::4],100))
open(sys.argv[3],'w').write("""// Litar Sepang. Made by tools/circuit/build.py, do not edit by hand.
// Centreline, widths and racing line: TUM Racetrack Database (LGPL-3.0),
// https://github.com/TUMFTM/racetrack-database. Heights are estimated.
export default """+json.dumps(data,separators=(',',':'))+'\n')
np.savez('/home/claude/game/trk/t.npz',c=c,wl=wl,wr=wr,wall=wall,off=off,turn=turn,right=right,z=z)
import cv2
im=np.full((1300,1400,3),40,np.uint8);S=1.05;P=lambda p:tuple(int(v) for v in ((p[0]-c[:,0].min())*S+60,1240-(p[1]-c[:,1].min())*S))
for j in range(0,LAP,2):
    cv2.line(im,P(c[j]-right[j]*wall[j,0]),P(c[j]+right[j]*wall[j,1]),(60,110,60),2)
for j in range(LAP):
    cv2.line(im,P(c[j]-right[j]*wl[j]),P(c[j]+right[j]*wr[j]),(150,150,150),2)
for j in range(LAP):cv2.circle(im,P(c[j]+right[j]*off[j]),0,(0,120,255),-1)
for j in range(0,LAP,250):cv2.putText(im,str(j),P(c[j]+right[j]*30),0,.5,(255,255,255),1)
cv2.imwrite('/home/claude/game/sh/t.jpg',im)
