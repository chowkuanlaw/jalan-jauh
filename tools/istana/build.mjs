// Puts a Malay istana on the lake island in place of the Italian fort.
//   node tools/istana/build.mjs <original forte.bin> <output> <bake binary>
// The rock, its ledges and the pilgrim stair of the original are kept.
// Local axes: x east, y up, z towards the landing. Metres.
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync,gzipSync} from 'node:zlib'
import {execFileSync} from 'node:child_process'
const [input,output,bake]=process.argv.slice(2)
const PI=Math.PI,{sin,cos,min,max,abs,hypot,round,ceil,floor}=Math
const sub=(a,b)=>a.map((v,i)=>v-b[i]),add=(a,b)=>a.map((v,i)=>v+b[i]),mul=(a,k)=>a.map(v=>v*k)
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const norm=a=>{const l=hypot(...a)||1;return a.map(v=>v/l)},lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t)
// Cells of forte.webp, then the plain finishes of the shader.
const STONE=0,SMALL=1,BRICK=2,LIME=3,TILE=4,TEAL=6,WOOD=7,WINDOW=8,PANEL=9,ARCH=10,DOOR=11,FLAG=12,PALM=13,TREE=14,IVY=15,FLAT=16,METAL=17,LAMP=18,LIT=32
const size=[5,4,3,6,4.2,4,3.2,3.2]
const gold=[250,186,64],cream=[250,240,214],yellow=[255,222,142],timber=[196,146,104],dark=[126,86,62],white=[246,242,232],terra=[255,214,196]

class Mesh{
  constructor(){this.v=[];this.i=[[],[],[]];this.groups={}}
  group(name,make){const a=this.v.length;make();this.groups[name]=[a,this.v.length-a]}
  poly(pts,code,tint,uvs,t=0,n){
    const N=n??norm(cross(sub(pts[1],pts[0]),sub(pts[2],pts[0]))),s=this.v.length
    if(!Number.isFinite(N[0]))return
    pts.forEach((p,k)=>this.v.push({p,n:N,code,tint,uv:uvs[k]}))
    for(let k=1;k<pts.length-1;k++){
      const e=cross(sub(pts[k],pts[0]),sub(pts[k+1],pts[0]))
      if(hypot(...e)>1e-3)this.i[t].push(s,s+k,s+k+1)
    }
  }
  // Counter-clockwise from outside. Tiled cells repeat by metres.
  quad(a,b,c,d,code,tint=white,t=0,{cell=5,fit,shift=0}={}){
    const w=max(hypot(...sub(b,a)),hypot(...sub(c,d))),h=hypot(...sub(d,a)),k=code%32,S=k<8?size[k]:1
    const u=fit||k>=8?1:w/S,v=fit||k>=8?1:h/S,nx=k>=8&&k<16||t===2?1:max(1,round(w/cell)),ny=k>=8&&k<16||t===2?1:max(1,round(h/cell))
    const at=(s,q)=>lerp(lerp(a,b,s),lerp(d,c,s),q)
    for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
      const s0=i/nx,s1=(i+1)/nx,q0=j/ny,q1=(j+1)/ny
      this.poly([at(s0,q0),at(s1,q0),at(s1,q1),at(s0,q1)],code,tint,[[shift+s0*u,q0*v],[shift+s1*u,q0*v],[shift+s1*u,q1*v],[shift+s0*u,q1*v]],t)
    }
  }
  box(x0,y0,z0,x1,y1,z1,code,tint=white,t=0,sides='nsewt'){
    const q=(...p)=>this.quad(...p,code,tint,t)
    if(sides.includes('s'))q([x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1])
    if(sides.includes('n'))q([x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0])
    if(sides.includes('e'))q([x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1])
    if(sides.includes('w'))q([x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0])
    if(sides.includes('t'))q([x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0])
    if(sides.includes('d'))q([x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1])
  }
  // Prism between two outlines with the same number of corners.
  loft(lo,hi,code,tint=white,t=0,o){for(let k=0;k<lo.length;k++){const n=(k+1)%lo.length;this.quad(lo[k],lo[n],hi[n],hi[k],code,tint,t,o)}}
  cap(ring,code,tint=white,t=0){
    const S=size[code%32]??1,c=ring.reduce(add).map(v=>v/ring.length)
    for(let k=0;k<ring.length;k++){const p=[c,ring[k],ring[(k+1)%ring.length]];this.poly(p,code,tint,p.map(v=>[(v[0]-c[0])/S,(v[2]-c[2])/S]),t,[0,1,0])}
  }
  lathe(x,z,profile,n,code,tint,t=0){
    for(let k=0;k<profile.length-1;k++){
      const [r0,y0]=profile[k],[r1,y1]=profile[k+1]
      for(let i=0;i<n;i++){
        const a=-2*PI*i/n,b=-2*PI*(i+1)/n,P=(r,q,y)=>[x+r*cos(q),y,z+r*sin(q)]
        this.poly(r1<.01?[P(r0,a,y0),P(r0,b,y0),P(0,b,y1)]:[P(r0,a,y0),P(r0,b,y0),P(r1,b,y1),P(r1,a,y1)],code,tint,[[0,0],[1,0],[1,1],[0,1]],t)
      }
    }
  }
}
const g=new Mesh()
const ring=(pts,y)=>pts.map(([x,z])=>[x,y,z])
// Chamfered rectangle, counter-clockwise seen from above with z to the south.
const chamfer=(x0,z0,x1,z1,c)=>[[x0+c,z1],[x1-c,z1],[x1,z1-c],[x1,z0+c],[x1-c,z0],[x0+c,z0],[x0,z0+c],[x0,z1-c]]
const rect=(x0,z0,x1,z1)=>[[x0,z1],[x1,z1],[x1,z0],[x0,z0]]
const grow=(p,d)=>{const n=p.length;return p.map((q,k)=>{const a=p[(k+n-1)%n],b=p[(k+1)%n],e=norm([q[1]-a[1],-(q[0]-a[0]),0].slice(0,2).concat(0)),f=norm([b[1]-q[1],-(b[0]-q[0]),0]);const s=[e[0]+f[0],e[1]+f[1]],l=1+e[0]*f[0]+e[1]*f[1];return [q[0]-s[0]*d/l*-1*-1,q[1]-s[1]*d/l*-1*-1]})}

function finial(x,y,z,h,t=0){
  g.lathe(x,z,[[.42*h/3,y-.1],[.5*h/3,y+.18*h],[.16*h/3,y+.34*h],[.36*h/3,y+.46*h],[.1*h/3,y+.62*h],[0,y+h]],6,METAL,gold,t)
}
function flag(x,y,z,w,h,pole){
  g.lathe(x,z,[[.11,y],[.07,y+pole],[0,y+pole+.4]],5,METAL,[210,206,196],0)
  const n=5
  for(let i=0;i<n;i++)g.quad([x+w*i/n,y+pole-h,z],[x+w*(i+1)/n,y+pole-h,z],[x+w*(i+1)/n,y+pole,z],[x+w*i/n,y+pole,z],FLAG+LIT,white,0)
  const m=g.v.length;for(let i=0;i<n;i++)for(let k=0;k<4;k++){const q=g.v[m-4*n+4*i+k];q.uv=[(i+(k===1||k===2?1:0))/n,k>1?1:0]}
}
// Hipped tier with a flared eave, gilt fascia and soffit.
function tier(x0,z0,x1,z1,y,over,rise,inset,{t=0,soffit=true,tint=terra}={}){
  const e=rect(x0-over,z0-over,x1+over,z1+over),m=rect(x0+inset*.12,z0+inset*.12,x1-inset*.12,z1-inset*.12),h=rect(x0+inset,z0+inset,x1-inset,z1-inset)
  g.loft(ring(e,y),ring(m,y+rise*.3),TILE,tint,t,{cell:7});g.loft(ring(m,y+rise*.3),ring(h,y+rise),TILE,tint,t,{cell:7})
  g.loft(ring(e,y-.42),ring(e,y),FLAT,gold,t)
  if(soffit)g.loft(ring(rect(x0,z0,x1,z1),y-.42).reverse(),ring(e,y-.42).reverse(),WOOD,dark,1)
  for(let k=0;k<4;k++){const a=ring(m,y+rise*.3)[k],b=ring(h,y+rise)[k],s=norm(cross(sub(b,a),[0,1,0]));const w=mul(s,.22);g.quad(sub(a,w),add(a,w),add(b,w),sub(b,w),FLAT,[214,150,66],1);g.v.slice(-4).forEach(q=>{q.p=[q.p[0],q.p[1]+.12,q.p[2]]})}
  return [x0+inset,z0+inset,x1-inset,z1-inset]
}
// Gabled roof along z (dir 'z') or x with crossed barge boards.
function gable(x0,z0,x1,z1,y,over,rise,dir,{t=0,front=true,back=true,tint=terra}={}){
  const P=(a,h,b)=>dir==='z'?[a,h,b]:[b,h,-a],[a0,a1,b0,b1]=dir==='z'?[x0,x1,z0,z1]:[-z1,-z0,x0,x1]
  const c=(a0+a1)/2,w=(a1-a0)/2+over,e0=b0-(back?over:0),e1=b1+(front?over:0),top=y+rise,kink=.42,yk=y+rise*.27
  for(const s of [-1,1]){
    const q=(a,h,b,k,b2)=>s>0?g.quad(P(c+s*a,h,b),P(c+s*a,h,b2),P(c+s*k[0],k[1],b2),P(c+s*k[0],k[1],b),TILE,tint,t,{cell:7}):g.quad(P(c+s*a,h,b2),P(c+s*a,h,b),P(c+s*k[0],k[1],b),P(c+s*k[0],k[1],b2),TILE,tint,t,{cell:7})
    q(w,y,e1,[w*(1-kink),yk+rise*.1],e0);q(w*(1-kink),yk+rise*.1,e1,[0,top],e0)
    const f=s>0?[e1,e0]:[e0,e1];g.quad(P(c+s*w,y-.4,f[0]),P(c+s*w,y-.4,f[1]),P(c+s*w,y,f[1]),P(c+s*w,y,f[0]),FLAT,gold,t)
  }
  for(const [on,b,d] of [[front,e1,1],[back,e0,-1]]){
    if(!on)continue
    const face=b-d*over*.8,hw=(a1-a0)/2,pts=[P(c-d*w*.94,y,face),P(c+d*w*.94,y,face),P(c+d*w*(1-kink),yk+rise*.1,face),P(c,top-.1,face),P(c-d*w*(1-kink),yk+rise*.1,face)]
    g.poly(pts,TEAL,[226,170,96],pts.map(p=>[(dir==='z'?p[0]:p[2])/3,p[1]/3]),t)
    // Rising sun of slats in the gable end
    for(let k=0;k<7;k++){
      const q=PI*(k+.5)/7,L=rise*.8*(.55+.45*sin(q)),r=[c+cos(q)*L*(w/rise)*.62,y+.35+sin(q)*L*.86],o=[c,y+.35],n=norm([-(r[1]-o[1]),r[0]-o[0],0]).map(v=>v*.1)
      const F=face+d*.05,Q=[P(o[0]-n[0],o[1]-n[1],F),P(o[0]+n[0],o[1]+n[1],F),P(r[0]+n[0],r[1]+n[1],F),P(r[0]-n[0],r[1]-n[1],F)]
      g.quad(...(dir==='z'?d>0:d>0)?[Q[1],Q[0],Q[3],Q[2]]:Q,FLAT,gold,2)
    }
    for(const s of [-1,1]){
      const A=P(c+s*w*1.02,y-.1,b),B=P(c+s*w*(1-kink),yk+rise*.1+.12,b),C=P(c-s*w*.11,top+rise*.2,b),h=[0,.52,0]
      for(const [p,q] of [[A,B],[B,C]])g.quad(...(s*d>0?[p,q,add(q,h),add(p,h)].reverse().map((_,i,a)=>a[(i+3)%4]):[p,q,add(q,h),add(p,h)]),FLAT,gold,t)
      for(const [p,q] of [[A,B],[B,C]])g.quad(...(s*d>0?[p,q,add(q,h),add(p,h)]:[q,p,add(p,h),add(q,h)]),FLAT,gold,2)
    }
  }
}
// A bay wall: base colour, corner posts and evenly set openings.
function wall(a,b,y0,y1,{code=LIME,tint=yellow,open=[WINDOW],w=1.5,h=2.6,sill=.9,pitch=2.8,lit=.55,t=0,seed=1,posts=true}={}){
  const L=hypot(b[0]-a[0],b[1]-a[1]),d=[(b[0]-a[0])/L,(b[1]-a[1])/L],n=[-d[1]*-1,-d[0]],N=[-(-d[1]),-d[0]]
  const out=[-d[1]*-1,-d[0]],P=(s,y,o=0)=>[a[0]+d[0]*s-d[1]*-1*0+out2[0]*o,y,a[1]+d[1]*s+out2[1]*o]
  var out2
  out2=[-d[1],d[0]]
  g.quad(P(0,y0),P(L,y0),P(L,y1),P(0,y1),code,tint,0)
  const m=max(1,round((L-.7)/pitch)),q=(L-.5)/m
  for(let i=0;i<m;i++){
    const c=.25+q*(i+.5),kind=open[i%open.length],on=((i*37+seed*17)%10)/10<lit?LIT:0
    g.quad(P(c-w/2,y0+sill,.06),P(c+w/2,y0+sill,.06),P(c+w/2,y0+sill+h,.06),P(c-w/2,y0+sill+h,.06),kind+(kind<11?on:0),white,1)
  }
  if(posts)for(let i=0;i<=m;i++){
    const c=min(L-.16,max(.16,.25+q*i))
    const p=[P(c-.15,y0),P(c+.15,y0),P(c+.15,y0,.16),P(c-.15,y0,.16)]
    g.quad(P(c-.15,y0,.16),P(c+.15,y0,.16),P(c+.15,y1,.16),P(c-.15,y1,.16),WOOD,dark,1)
    g.quad(P(c+.15,y0,.16),P(c+.15,y0,0),P(c+.15,y1,0),P(c+.15,y1,.16),WOOD,dark,2);g.quad(P(c-.15,y0,0),P(c-.15,y0,.16),P(c-.15,y1,.16),P(c-.15,y1,0),WOOD,dark,2)
  }
  for(const y of [y0,y1-.4])g.quad(P(0,y,.12),P(L,y,.12),P(L,y+.4,.12),P(0,y+.4,.12),FLAT,y===y0?cream:gold,1)
}
const walls=(x0,z0,x1,z1,y0,y1,o={})=>rect(x0,z0,x1,z1).forEach((p,k,a)=>{if(!(o.skip??'').includes('senw'[k]))wall(p,a[(k+1)%4],y0,y1,{...o,seed:(o.seed??1)+k*3})})
function railing(p,y,{t=1,h=1,closed=true,gap=2.1}={}){
  for(let k=0;k<p.length-(closed?0:1);k++){
    const a=p[k],b=p[(k+1)%p.length],L=hypot(b[0]-a[0],b[1]-a[1]),m=max(1,round(L/gap)),d=[(b[0]-a[0])/L,(b[1]-a[1])/L],o=[-d[1]*.16,d[0]*.16]
    const at=(s,e,v)=>[a[0]+d[0]*s+o[0]*e,v,a[1]+d[1]*s+o[1]*e]
    for(const [lo,hi] of [[y+.06,y+.3],[y+h-.2,y+h]]){g.quad(at(0,1,lo),at(L,1,lo),at(L,1,hi),at(0,1,hi),FLAT,cream,t);g.quad(at(L,-1,lo),at(0,-1,lo),at(0,-1,hi),at(L,-1,hi),FLAT,cream,t);g.quad(at(0,1,hi),at(L,1,hi),at(L,-1,hi),at(0,-1,hi),FLAT,cream,t)}
    for(let i=0;i<m*3;i++){const s=L*(i+.5)/(m*3);if(i%3!==1)g.quad(at(s-.13,.3,y+.3),at(s+.13,.3,y+.3),at(s+.13,.3,y+h-.2),at(s-.13,.3,y+h-.2),FLAT,white,2)}
    for(let i=0;i<=m;i++){const s=L*i/m,c=[a[0]+d[0]*s,a[1]+d[1]*s];if(i===m&&closed)continue;g.box(c[0]-.24,y,c[1]-.24,c[0]+.24,y+h+.18,c[1]+.24,FLAT,cream,t)}
  }
}
const column=(x,z,y0,y1,r=.26,t=1)=>{g.box(x-r*1.5,y0,z-r*1.5,x+r*1.5,y0+.6,z+r*1.5,FLAT,cream,2);g.lathe(x,z,[[r,y0+.5],[r*.86,y1-.4]],6,WOOD,timber,t);g.box(x-r*1.5,y1-.4,z-r*1.5,x+r*1.5,y1,z+r*1.5,FLAT,gold,2,'nsew')}
const lamp=(x,y,z)=>{g.lathe(x,z,[[.07,y],[.06,y+2.1]],4,METAL,[60,58,52],2);g.box(x-.2,y+2.1,z-.2,x+.2,y+2.6,z+.2,LAMP,[255,214,140],2,'nsew');g.lathe(x,z,[[.34,y+2.6],[0,y+2.95]],4,METAL,[60,58,52],2)}
// A freestanding balai: square, open or walled, with a stacked pyramid roof.
function balai(cx,cz,y,s,h,{closed=false,tiers=2,t=0}={}){
  if(closed)walls(cx-s,cz-s,cx+s,cz+s,y,y+h,{open:[WINDOW],w:1.3,h:h*.55,sill:h*.22,pitch:2.4,seed:cx|0})
  else for(const a of [-1,1])for(const b of [-1,1])column(cx+a*s*.88,cz+b*s*.88,y,y+h,.24,0)
  let r=[cx-s,cz-s,cx+s,cz+s],Y=y+h+.4
  for(let k=0;k<tiers;k++){
    const last=k===tiers-1,w=(r[2]-r[0])/2
    r=tier(...r,Y,k?.7:1.25,last?w*1.35:w*.62,last?w-.02:w*.5,{t})
    Y+=last?w*1.35:w*.62
    if(!last){g.loft(ring(rect(...r),Y-.3),ring(rect(...r),Y+.75),FLAT,yellow,t);Y+=1.1}
  }
  finial(cx,Y-.2,cz,2.2,t)
}

const LOW=30.4,TOP=36.9
const lower=chamfer(-27,-25,28,26.4,8),upper=chamfer(-21.5,-20.5,22.5,17.6,5)
g.group('Terraces',()=>{
  const foot=grow(lower,2.2)
  g.loft(ring(foot,13),ring(lower,LOW-.5),STONE,[236,226,206],0,{cell:6})
  g.loft(ring(grow(lower,.35),LOW-.5),ring(grow(lower,.35),LOW),FLAT,cream,0,{cell:8})
  // Paving around the foot of the upper terrace
  lower.forEach((p,k)=>{const q=lower[(k+1)%8],a=upper[k],b=upper[(k+1)%8];g.quad([p[0],LOW,p[1]],[q[0],LOW,q[1]],[b[0],LOW,b[1]],[a[0],LOW,a[1]],SMALL,[226,214,196],0,{cell:6})})
  g.loft(ring(upper,LOW),ring(upper,TOP-.5),SMALL,[250,238,214],0,{cell:6})
  g.loft(ring(grow(upper,.35),TOP-.5),ring(grow(upper,.35),TOP),FLAT,cream,0,{cell:8})
  g.cap(ring(grow(upper,.35),TOP),SMALL,[226,214,196])
  for(let i=0;i<9;i++)g.quad([-20+i*4.6,LOW+1.2,17.68],[-18+i*4.6,LOW+1.2,17.68],[-18+i*4.6,LOW+4.6,17.68],[-20+i*4.6,LOW+4.6,17.68],i===4?DOOR:ARCH+LIT*(i%2),white,1)
  for(let i=0;i<7;i++)g.quad([22.58,LOW+1.2,12-i*4.2],[22.58,LOW+1.2,10-i*4.2],[22.58,LOW+4.6,10-i*4.2],[22.58,LOW+4.6,12-i*4.2],ARCH+LIT*(i%2),white,1)
  const vines=[[-16,26.6,3.2],[-6,26.6,2.8],[4,26.6,3.4],[24.5,22.3,0]]
  for(const [x,z,w] of vines)if(w)g.quad([x,LOW-6.2,z+.32],[x+w,LOW-6.2,z+.32],[x+w,LOW-.6,z-.1],[x,LOW-.6,z-.1],IVY,white,1)
})
g.group('Balustrades',()=>{railing(lower.map(p=>[p[0]*.985,p[1]*.985]),LOW);const u=upper.map(p=>[p[0]*.985,p[1]*.985]);railing([[5,u[0][1]],...u.slice(1),u[0],[-3.6,u[0][1]]],TOP,{closed:false})})
g.group('Tangga besar',()=>{
  // Broad stair up the middle, between two low walls
  const n=16,x0=-3.4,x1=4.8,z0=17.6,z1=24.6
  for(let i=0;i<n;i++){const y=TOP-(TOP-LOW)*i/n,z=z0+(z1-z0)*i/n,Z=z0+(z1-z0)*(i+1)/n,Y=TOP-(TOP-LOW)*(i+1)/n;g.quad([x0,Y,Z],[x1,Y,Z],[x1,y-.0,Z],[x0,y,Z],FLAT,[214,204,186],i%4?1:0);g.quad([x0,y,Z],[x1,y,Z],[x1,y,z],[x0,y,z],SMALL,[240,230,210],0)}
  for(const [a,b] of [[x0-.7,x0],[x1,x1+.7]]){
    const P=[[z0,LOW],[z1,LOW],[z1,LOW+1.1],[z0,TOP+1]]
    g.poly(P.map(([z,y])=>[b,y,z]).reverse(),FLAT,cream,P.map(()=>[0,0]),0,[1,0,0]);g.poly(P.map(([z,y])=>[a,y,z]),FLAT,cream,P.map(()=>[0,0]),0,[-1,0,0])
    g.quad([a,LOW+1.1,z1],[b,LOW+1.1,z1],[b,TOP+1,z0],[a,TOP+1,z0],FLAT,cream,0);g.quad([a,LOW,z1],[b,LOW,z1],[b,LOW+1.1,z1],[a,LOW+1.1,z1],FLAT,cream,0)
    lamp((a+b)/2,LOW+1.1,z1-.4);lamp((a+b)/2,TOP+1,z0+.2)
  }
})
const cx=.7
g.group('Balairung seri',()=>{
  // Great hall: masonry arcade below, timber state rooms above, three roofs
  const x0=cx-14,x1=cx+14,z0=-11,z1=6
  g.box(x0-1.2,TOP,z0-1.2,x1+1.2,TOP+.9,z1+1.2,FLAT,cream,0)
  walls(x0,z0,x1,z1,TOP+.9,TOP+5.4,{code:LIME,tint:yellow,open:[ARCH],w:2.3,h:3.3,sill:.2,pitch:3.1,lit:.6,posts:false})
  g.box(x0-.7,TOP+5.4,z0-.7,x1+.7,TOP+5.9,z1+.7,FLAT,gold,0,'nsewtd')
  walls(x0,z0,x1,z1,TOP+5.9,TOP+10.2,{code:WOOD,tint:timber,open:[WINDOW,WINDOW,PANEL],w:1.55,h:2.7,sill:.8,pitch:2.35,lit:.6,seed:4})
  let r=tier(x0,z0,x1,z1,TOP+10.5,2.1,4.4,4.2),y=TOP+14.6
  walls(...r,y,y+1.9,{code:FLAT,tint:yellow,open:[PANEL],w:1.3,h:1.1,sill:.4,pitch:1.9,posts:false,lit:.8});y+=2.1
  r=tier(...r,y,1.35,3,2.3);y+=2.9
  walls(...r,y,y+1.5,{code:FLAT,tint:yellow,open:[PANEL],w:1.1,h:.85,sill:.3,pitch:1.6,posts:false,lit:.8});y+=1.7
  gable(r[0],r[1],r[2],r[3],y,1.2,4.4,'x')
  for(const x of [r[0]+1.2,cx,r[2]-1.2])finial(x,y+4.3,(r[1]+r[3])/2,x===cx?3.4:2.2)
  flag(cx,y+7.4,(r[1]+r[3])/2,4.6,2.7,6.4)
})
g.group('Anjung',()=>{
  // Porch over the head of the stair, with the rising-sun gable
  const x0=cx-4.6,x1=cx+4.6,z0=6,z1=14.4,y=TOP
  g.box(x0-.4,y,z0,x1+.4,y+.9,z1+.4,FLAT,cream,0,'sewt')
  for(const x of [x0+.3,cx-1.7,cx+1.7,x1-.3])column(x,z1-.3,y+.9,y+5.9,.3,0)
  for(const x of [x0+.3,x1-.3])for(const z of [8.6,11.4])column(x,z,y+.9,y+5.9,.3,0)
  for(let i=0;i<4;i++)g.box(cx-2.2,y+.9-.225*(i+1),z1+.4+.35*i,cx+2.2,y+.9-.225*i,z1+.75+.35*i,FLAT,cream,1,'st')
  g.box(x0-.2,y+5.9,z0,x1+.2,y+6.6,z1+.2,FLAT,gold,0,'sewd')
  walls(x0,z0,x1,z1,y+6.6,y+9.2,{code:WOOD,tint:timber,open:[WINDOW],w:1.35,h:1.9,sill:.35,pitch:2.1,skip:'n',seed:2})
  gable(x0,z0-4,x1,z1,y+9.5,1.5,5.6,'z',{back:false})
  finial(cx,y+15,z1+1,2.4)
})
g.group('Sayap',()=>{
  for(const s of [-1,1]){
    const x0=s<0?cx-19.6:cx+14,x1=s<0?cx-14:cx+19.6,z0=-14.5,z1=10.4
    g.box(x0-.3,TOP,z0-.3,x1+.3,TOP+.7,z1+.3,FLAT,cream,0)
    walls(x0,z0,x1,z1,TOP+.7,TOP+4.6,{code:LIME,tint:cream,open:[WINDOW],w:1.5,h:2.5,sill:.7,pitch:2.7,seed:7+s,posts:true})
    walls(x0,z0,x1,z1,TOP+4.6,TOP+7.6,{code:WOOD,tint:timber,open:[WINDOW],w:1.4,h:1.9,sill:.5,pitch:2.35,seed:3+s})
    gable(x0,z0,x1,z1,TOP+7.9,1.3,4.2,'z')
    for(const z of [z0-.6,z1+.6])finial((x0+x1)/2,TOP+12,z,1.8)
  }
})
g.group('Balai jaga',()=>{
  // Watch pavilions on round bastions at the corners of the lower terrace
  for(const [x,z] of [[-23.5,22],[24.3,22],[24.3,-20.6],[-23.5,-20.6]]){
    g.lathe(x,z,[[6.4,8],[5.5,LOW+.4],[5.9,LOW+.4],[5.9,LOW+1.5]],12,STONE,[244,234,212],0)
    const c=Array.from({length:12},(_,k)=>[x+5.9*cos(2*PI*k/12),z-5.9*sin(2*PI*k/12)]);g.cap(ring(c.map(p=>[p[0],p[1]]),LOW+1.5),SMALL,[230,218,198])
    balai(x,z,LOW+1.5,2.9,4.1,{closed:true,tiers:2})
  }
  // UVs of the drums, by metres around and up
})
g.group('Balai nobat',()=>{balai(-15.2,13.4,TOP,2,3,{tiers:2,t:0});balai(16.8,13.4,TOP,2,3,{tiers:2,t:0})})
g.group('Jeti',()=>{
  // Timber landing, a boathouse on stilts and two sampan
  const y=1.7
  for(let i=0;i<9;i++)for(const z of [41.6,45]){g.lathe(17+i*3.4,z,[[.2,-3.6],[.17,y]],5,WOOD,dark,0)}
  g.box(15.6,y,41,45.6,y+.24,45.6,WOOD,timber,0,'nsewtd')
  g.box(33.5,y,33,43.5,y+.24,41,WOOD,timber,0,'nsewtd')
  for(const x of [34,38.5,43])for(const z of [33.5,37])g.lathe(x,z,[[.2,-3.6],[.17,y]],5,WOOD,dark,0)
  walls(34.6,34,42.4,40,y+.24,y+3.5,{code:WOOD,tint:timber,open:[WINDOW],w:1.2,h:1.7,sill:.8,pitch:2.4,seed:5})
  gable(34.6,34,42.4,40,y+3.7,1.1,3.2,'x')
  for(let i=0;i<5;i++)lamp(17.5+i*6.6,y+.24,45.2)
  for(const [x,z,L] of [[24,48,5.4],[35,48.4,4.4]]){
    const n=6,R=t=>.85*sin(PI*min(.98,max(.02,t)))**.6,H=t=>.28+1.2*abs(t-.5)**2*2
    for(let i=0;i<n;i++){const a=i/n,b=(i+1)/n,X=t=>x+L*(t-.5)
      for(const s of [-1,1]){const q=[[X(a),.02,z+s*R(a)*.4],[X(b),.02,z+s*R(b)*.4],[X(b),.2+H(b),z+s*R(b)],[X(a),.2+H(a),z+s*R(a)]];g.quad(...(s>0?q:[q[1],q[0],q[3],q[2]]),TEAL+0,i%2?[255,190,120]:[255,176,110],0)}
      g.quad([X(a),.26,z+R(a)*.6],[X(b),.26,z+R(b)*.6],[X(b),.26,z-R(b)*.6],[X(a),.26,z-R(a)*.6],WOOD,dark,1)}
  }
})

// ---- original island
const b=gunzipSync(readFileSync(input)),J=b.readUInt32LE(4),meta=JSON.parse(b.subarray(8,8+J))
let o=8+J
const take=(T,n)=>{const v=new T(b.buffer.slice(b.byteOffset+o,b.byteOffset+o+n*T.BYTES_PER_ELEMENT));o+=v.byteLength;return v}
const P0=take(Int16Array,meta.count*3),N0=take(Int8Array,meta.count*4),F0=take(Uint8Array,meta.count*4),U0=take(Int16Array,meta.count*2),I0=take(Uint16Array,meta.indexCounts[2])
const old=[]
for(const name of ['Glacial limestone','Scree and broken shelves','Scalinata dei Pescatori']){
  const [a,n]=meta.groups[name],s=g.v.length
  g.group(name.replace('Scalinata dei Pescatori','Tangga batu'),()=>{for(let i=a;i<a+n;i++)g.v.push({p:[0,1,2].map(q=>P0[i*3+q]/meta.positionUnits),n:[0,1,2].map(q=>N0[i*4+q]/127),code:N0[i*4+3],tint:[...F0.subarray(i*4,i*4+3)],uv:[U0[i*2]/meta.uvUnits,U0[i*2+1]/meta.uvUnits]})})
  old.push([a,n,s])
}
for(let i=0;i<I0.length;i+=3){const h=old.find(([a,n])=>I0[i]>=a&&I0[i]<a+n);if(h)g.i[i<meta.indexCounts[0]?0:i<meta.indexCounts[1]?1:2].push(...[0,1,2].map(k=>I0[i+k]-h[0]+h[2]))}
// ---- planting, rooted on the rock itself
const faces=[];for(const list of g.i)for(let k=0;k<list.length;k+=3)if([5].includes(g.v[list[k]].code)||g.v[list[k]].code<8)faces.push([0,1,2].map(q=>g.v[list[k+q]]))
const ground=(x,z)=>{let y=-1e9,c=0,n=null;for(const [a,b,d] of faces){const A=a.p,B=b.p,D=d.p,e=(B[0]-A[0])*(D[2]-A[2])-(D[0]-A[0])*(B[2]-A[2]);if(abs(e)<1e-6)continue;const u=((x-A[0])*(D[2]-A[2])-(D[0]-A[0])*(z-A[2]))/e,v=((B[0]-A[0])*(z-A[2])-(x-A[0])*(B[2]-A[2]))/e;if(u<0||v<0||u+v>1)continue;const h=A[1]+u*(B[1]-A[1])+v*(D[1]-A[1]);if(h>y){y=h;c=a.code;n=a.n}}return {y,code:c,n}}
let seed=11;const rnd=()=>{seed=seed*16807%2147483647;return seed/2147483647}
function plant(x,z,h,code,y,wide){
  const w=h*wide/2,a=rnd()*PI
  for(let k=0;k<2;k++){
    const c=cos(a+k*PI/2)*w,s=sin(a+k*PI/2)*w,q=[[x-c,y-h*.05,z-s],[x+c,y-h*.05,z+s],[x+c,y+h,z+s],[x-c,y+h,z-s]],tint=[220+rnd()*35,225+rnd()*30,205+rnd()*40]
    g.poly(q,code,tint,[[.01,0],[.99,0],[.99,1],[.01,1]],0);g.poly([q[1],q[0],q[3],q[2]],code,tint,[[.99,0],[.01,0],[.01,1],[.99,1]],0)
  }
}
g.group('Pokok',()=>{
  let n=0
  for(let k=0;k<900&&n<74;k++){
    const a=rnd()*2*PI,r=22+rnd()*34,x=cos(a)*r,z=sin(a)*r,q=ground(x,z)
    if(q.code!==5||q.y<1.6||q.y>27||x>8&&z>22&&r<54)continue
    const low=q.y<9&&rnd()<.62
    plant(x,z,low?8+rnd()*4.5:7+rnd()*5.5,low?PALM:TREE,q.y,low?.8:.92);n++
  }
  for(const [x,z,h] of [[-18,23.8,9.5],[-11,24.2,8.4],[10.5,24.4,8.8],[18.6,24,9.8],[25.6,12,9],[25.8,2,8.2],[25.6,-9,9.4],[-24.4,10,9],[-24.4,-4,8.6]])plant(x,z,h,PALM,LOW,.8)
  for(const [x,z] of [[-8.5,15.6],[9.8,15.6],[-19,-17],[20,-17]])plant(x,z,4.4,TREE,TOP,.95)
})
// drums: unwrap by angle
{const [a,n]=g.groups['Balai jaga'];for(let i=a;i<a+n;i++){const v=g.v[i];if(v.code===STONE){const c=[[-23.5,22],[24.3,22],[24.3,-20.6],[-23.5,-20.6]].reduce((m,q)=>hypot(q[0]-v.p[0],q[1]-v.p[2])<hypot(m[0]-v.p[0],m[1]-v.p[2])?q:m);const ny=v.n;let t=Math.atan2(-(v.p[2]-c[1]),v.p[0]-c[0]);const m=Math.atan2(-ny[2],ny[0]);while(t-m>PI)t-=2*PI;while(m-t>PI)t+=2*PI;v.uv=[t*5.7/5,v.p[1]/5]}}}

// ---- shade and sun
const all=g.i.flat(),solid=[];for(let k=0;k<all.length;k+=3)if(![12,13,14,15].includes(g.v[all[k]].code%32))solid.push(all[k],all[k+1],all[k+2])
const sun=(h,az=-.536)=>{const w=[sin(az)*cos(h),sin(h),-cos(az)*cos(h)],r=-meta.site[2];return [w[0]*cos(r)+w[2]*sin(r),w[1],-w[0]*sin(r)+w[2]*cos(r)]}
const tris=new Float32Array(solid.length*3);solid.forEach((v,i)=>tris.set(g.v[v].p,i*3));const vs=new Float32Array(g.v.length*6);g.v.forEach((v,i)=>{vs.set(v.p,i*6);vs.set(v.n,i*6+3)})
writeFileSync('/tmp/istana.in',Buffer.concat([Buffer.from(new Int32Array([solid.length/3,g.v.length]).buffer),Buffer.from(new Float32Array([...sun(.206),...sun(.062)]).buffer),Buffer.from(tris.buffer),Buffer.from(vs.buffer)]))
execFileSync(bake,['/tmp/istana.in','/tmp/istana.out'])
const shade=readFileSync('/tmp/istana.out'),n=g.v.length
if(n>65535)throw Error('Too many vertices '+n)
const pu=meta.positionUnits,uu=meta.uvUnits,pos=new Int16Array(n*3),pro=new Int8Array(n*4),fin=new Uint8Array(n*4),uv=new Int16Array(n*2)
g.v.forEach((v,i)=>{
  v.p.forEach((c,q)=>pos[i*3+q]=round(c*pu));const m=norm(v.n);m.forEach((c,q)=>pro[i*4+q]=round(c*127));pro[i*4+3]=v.code
  v.tint.forEach((c,q)=>fin[i*4+q]=max(0,min(255,round(c))))
  const green=v.code>=13&&v.code<16
  fin[i*4+3]=green?63+192:round(63*(.25+.75*shade[i*3]/255))+(shade[i*3+1]?64:0)+(shade[i*3+2]?128:0)
  uv[i*2]=max(-32768,min(32767,round(v.uv[0]*uu)));uv[i*2+1]=max(-32768,min(32767,round(v.uv[1]*uu)))
})
// Quantising can flip slivers. Drop those, and orient the rest by normal.
const lists=g.i.map(list=>{const r=[];for(let k=0;k<list.length;k+=3){const t=[list[k],list[k+1],list[k+2]],p=t.map(i=>[0,1,2].map(q=>pos[i*3+q])),e=cross(sub(p[1],p[0]),sub(p[2],p[0]));const d=e[0]*pro[t[0]*4]+e[1]*pro[t[0]*4+1]+e[2]*pro[t[0]*4+2];if(hypot(...e)<30)continue;r.push(...(d>0?t:[t[0],t[2],t[1]]))}return r})
const counts=[lists[0].length,lists[0].length+lists[1].length,lists[0].length+lists[1].length+lists[2].length]
let head=JSON.stringify({count:n,positionUnits:pu,uvUnits:uu,site:meta.site,dial:meta.dial,indexCounts:counts,groups:g.groups});while((8+Buffer.byteLength(head))%4)head+=' '
const h=Buffer.alloc(8);h.writeUInt32LE(0x31524f46,0);h.writeUInt32LE(Buffer.byteLength(head),4)
writeFileSync(output,gzipSync(Buffer.concat([h,Buffer.from(head),...[pos,pro,fin,uv,new Uint16Array(lists.flat())].map(a=>Buffer.from(a.buffer))]),{level:9}))
console.log({vertices:n,triangles:counts.map(c=>c/3)})
