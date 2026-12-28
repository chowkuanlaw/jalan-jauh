// The circuit's scenery, built from the survey when the page opens.
import * as T from 'three'
import {kinds} from './circuit-surface.js'
import {onCity} from './venue.js'
import {LINE,STAGE,bank,clamp,curve,halfWidth,heading,kerbAt,lineCurve,racingLine,roadPoint,smooth,wallAt} from './route.js'

const {abs,cos,sin,min,max,hypot,floor,ceil,round,sign,PI}=Math
export const SECTIONS=70
const span=STAGE/SECTIONS
export const mod=(v,n)=>((v%n)+n)%n
// Repeatable numbers, so everyone in a room sees the same place.
export function dice(seed){return ()=>{seed=seed+0x6d2b79f5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}}

// ---- lettering, boards and the flag, drawn once on a canvas
export const cells={ // x y w h on a 1024 x 1024 sheet
  finish:[0,896,1024,128],gantry:[0,0,1024,128],pits:[0,128,1024,96],flag:[0,232,384,192],b150:[400,232,96,192],b100:[504,232,96,192],b50:[608,232,96,192],
  a0:[0,440,512,96],a1:[512,440,512,96],a2:[0,540,512,96],a3:[512,540,512,96],a4:[0,640,512,96],a5:[512,640,512,96],tower:[720,232,300,192],post:[0,760,128,128]
}
function sheet(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=1024
  const c=canvas.getContext('2d')
  const box=(key,back)=>{const [x,y,w,h]=cells[key];c.fillStyle=back;c.fillRect(x,y,w,h);return [x,y,w,h]}
  const write=(key,back,ink,text,size,weight=800)=>{
    const [x,y,w,h]=box(key,back)
    c.fillStyle=ink;c.textAlign='center';c.textBaseline='middle'
    c.font=weight+' '+size+'px "Segoe UI",Arial,sans-serif'
    c.fillText(text,x+w/2,y+h/2+size*.04,w-24)
  }
  // The finish banner is 14 m by 1.45 m, so a square is narrower here than tall.
  {
    const [x,y,w,h]=box('finish','#f6f4ec'),n=4,k=h/n*.62
    c.fillStyle='#101114'
    for(let i=0;i*k<w;i++)for(let j=0;j<n;j++)if((i+j)%2)c.fillRect(x+i*k,y+j*h/n,min(k,w-i*k),h/n)
    c.fillStyle='#ffc400';c.fillRect(x+w/2-190,y,380,h)
    c.save();c.translate(x+w/2,y+h/2+5);c.scale(.62,1);c.fillStyle='#14161a';c.textAlign='center';c.textBaseline='middle'
    c.font='900 108px "Segoe UI",Arial,sans-serif';c.fillText('FINISH',0,0,560);c.restore()
  }
  write('gantry','#12233f','#f7f4ea','LITAR SEPANG',84)
  write('pits','#e9e6dd','#12233f','LITAR SEPANG   MALAYSIA   5.543 KM',52)
  write('tower','#12233f','#f3c74c','JALAN JAUH',46)
  write('b150','#f5f3ec','#15171a','150',50);write('b100','#f5f3ec','#15171a','100',50);write('b50','#f5f3ec','#15171a','50',56)
  write('a0','#b3201f','#fff6e6','JALAN JAUH',62);write('a1','#12233f','#f3c74c','LITAR SEPANG',62)
  write('a2','#f3c74c','#1b1c1e','TEH TARIK',64);write('a3','#0f6b4a','#f7f4ea','NASI LEMAK',62)
  write('a4','#f2efe6','#b3201f','BALIK KAMPUNG',56);write('a5','#1d6fa3','#ffffff','KOPI O KAW',62)
  write('post','#e98a1f','#17181a','M',86)
  // Jalur Gemilang: fourteen stripes, the crescent and the federal star.
  const [x,y,w,h]=box('flag','#ffffff')
  c.fillStyle='#cc0001';for(let i=0;i<14;i+=2)c.fillRect(x,y+h*i/14,w,h/14)
  c.fillStyle='#010066';c.fillRect(x,y,w/2,h*8/14)
  const cx=x+w*.19,cy=y+h*4/14,R=h*.21
  c.fillStyle='#ffcc00';c.beginPath();c.arc(cx,cy,R,0,PI*2);c.fill()
  c.fillStyle='#010066';c.beginPath();c.arc(cx+R*.36,cy,R*.86,0,PI*2);c.fill()
  c.fillStyle='#ffcc00';c.beginPath()
  for(let i=0;i<28;i++){const a=i*PI/14-PI/2,r=i%2?R*.42:R*.82;c.lineTo(cx+R*.72+cos(a)*r,cy+sin(a)*r)}
  c.fill()
  const texture=new T.CanvasTexture(canvas)
  texture.anisotropy=8;texture.generateMipmaps=true;texture.minFilter=T.LinearMipmapLinearFilter
  return texture
}

// ---- a growing mesh of flat faces in circuit coordinates
export class Solid{
  constructor(){this.p=[];this.n=[];this.t=[];this.c=[];this.k=[];this.i=[]}
  // Corners run around the face. uv is the place of each corner.
  quad(a,b,c,d,tone,kind=0,uv=[[0,0],[1,0],[1,1],[0,1]],normal){
    const at=this.p.length/3
    let nx,ny,nz
    if(normal)[nx,ny,nz]=normal
    else{
      const ux=c.x-a.x,uy=c.y-a.y,uz=c.z-a.z,vx=d.x-b.x,vy=d.y-b.y,vz=d.z-b.z
      nx=uy*vz-uz*vy;ny=uz*vx-ux*vz;nz=ux*vy-uy*vx
      const l=hypot(nx,ny,nz)||1;nx/=l;ny/=l;nz/=l
    }
    ;[a,b,c,d].forEach((q,j)=>{this.p.push(q.x,q.y,q.z);this.n.push(nx,ny,nz);this.t.push(...tone);this.c.push(...uv[j]);this.k.push(kind)})
    this.i.push(at,at+1,at+2,at,at+2,at+3)
  }
  // A box between two stations and two offsets, following the track.
  box(d0,d1,l0,l1,h0,h1,tone,{step=8,kind=0,top=tone,ends=true}={}){
    const n=max(1,ceil((d1-d0)/step))
    for(let i=0;i<n;i++){
      const a=d0+(d1-d0)*i/n,b=d0+(d1-d0)*(i+1)/n
      const P=(d,l,h)=>roadPoint(d,l,h)
      for(const l of [l0,l1])this.quad(P(a,l,h0),P(b,l,h0),P(b,l,h1),P(a,l,h1),tone,kind,[[a,h0],[b,h0],[b,h1],[a,h1]])
      this.quad(P(a,l0,h1),P(b,l0,h1),P(b,l1,h1),P(a,l1,h1),top)
      if(ends&&i===0)this.quad(P(a,l0,h0),P(a,l1,h0),P(a,l1,h1),P(a,l0,h1),tone,kind,[[l0,h0],[l1,h0],[l1,h1],[l0,h1]])
      if(ends&&i===n-1)this.quad(P(b,l0,h0),P(b,l1,h0),P(b,l1,h1),P(b,l0,h1),tone,kind,[[l0,h0],[l1,h0],[l1,h1],[l0,h1]])
    }
  }
  sign(cell,a,b,c,d){ // a b along the bottom, c d back along the top
    const [x,y,w,h]=cells[cell],u0=(x+1)/1024,u1=(x+w-1)/1024,v0=1-(y+h-1)/1024,v1=1-(y+1)/1024
    this.quad(a,b,c,d,[1,1,1],kinds.sign,[[u0,v0],[u1,v0],[u1,v1],[u0,v1]])
  }
  // A square post standing on the ground.
  post(p,h,w,tone,kind=0,uv){
    const e=w/2,V=(x,y,z)=>({x:p.x+x,y:p.y+y,z:p.z+z}),r=[[-e,-e],[e,-e],[e,e],[-e,e]]
    for(let i=0;i<4;i++){const a=r[i],b=r[(i+1)%4];this.quad(V(a[0],0,a[1]),V(b[0],0,b[1]),V(b[0],h,b[1]),V(a[0],h,a[1]),tone,kind,uv)}
    this.quad(V(-e,h,-e),V(e,h,-e),V(e,h,e),V(-e,h,e),tone,kind,uv)
  }
  mesh(material,layer=0){
    const g=new T.BufferGeometry()
    for(const [key,list,size] of [['position',this.p,3],['normal',this.n,3],['tone',this.t,3],['place',this.c,2],['kind',this.k,1]])g.setAttribute(key,new T.BufferAttribute(new Float32Array(list),size))
    g.setIndex(this.p.length/3>65535?new T.BufferAttribute(new Uint32Array(this.i),1):new T.BufferAttribute(new Uint16Array(this.i),1))
    return finish(new T.Mesh(g,material),layer)
  }
}
export function finish(mesh,layer){
  mesh.geometry.computeBoundingSphere()
  mesh.layers.set(layer);mesh.matrixAutoUpdate=mesh.matrixWorldAutoUpdate=false
  return mesh
}

const white=[.80,.79,.76],grey=[.50,.51,.52],steel=[.62,.64,.65],dark=[.09,.095,.10],concrete=[.55,.54,.51]
const navy=[.07,.13,.25],red=[.66,.10,.08],seat=[.13,.28,.46]

// ---- the paved ribbon with its run-off, one mesh per section
function braking(d){ // how hard cars slow down here, 0 to 1
  let need=0
  for(let i=8;i<=130;i+=8)need=max(need,smooth(.006,.022,abs(lineCurve(d+i)))*smooth(135,30,i))
  return need*(1-smooth(.004,.014,abs(lineCurve(d))))
}
export function ribbon(material){
  const root=new T.Group(),step=3
  // How far the ground may reach behind a barrier before a tight bend folds.
  const tail=(d,side)=>{let k=0;for(let j=-24;j<=24;j+=6)k=max(k,side*curve(d+j));return k>.001?min(3,max(.7,.93/k-wallAt(d,side))):3}
  for(let i=0;i<SECTIONS;i++){
    const rows=ceil(span/step),pos=[],nor=[],place=[],edges=[],sides=[],index=[]
    for(let j=0;j<=rows;j++){
      const d=span*(i+j/rows),hl=halfWidth(d,-1),hr=halfWidth(d,1),wl=wallAt(d,-1),wr=wallAt(d,1)
      const kl=kerbAt(d,-1),kr=kerbAt(d,1),line=racingLine(d),b=braking(d)
      const across=[[-wl-tail(d,-1),-1],[-wl-.5,0],[-(wl+hl+2)/2,0],[-hl-1.3,0],[-hl,0],[0,0],[hr,0],[hr+1.3,0],[(wr+hr+2)/2,0],[wr+.5,0],[wr+tail(d,1),-1]]
      const a=heading(d),up=new T.Vector3(-cos(a)*bank(d),1,-sin(a)*bank(d)).normalize()
      for(const [l,h] of across){
        const p=roadPoint(d,l,h)
        pos.push(p.x,p.y,p.z);nor.push(up.x,up.y,up.z);place.push(l,d)
        edges.push(hl,hr,kl,kr);sides.push(wl,wr,line,b)
      }
      if(j)for(let k=0;k<10;k++){const q=(j-1)*11+k,r=q+11;index.push(q,q+1,r+1,q,r+1,r)}
    }
    const g=new T.BufferGeometry()
    for(const [key,list,size] of [['position',pos,3],['normal',nor,3],['place',place,2],['edges',edges,4],['sides',sides,4]])g.setAttribute(key,new T.BufferAttribute(new Float32Array(list),size))
    g.setIndex(index)
    const m=finish(new T.Mesh(g,material),1)
    m.name='road';root.add(m)
  }
  return root
}

// ---- distances from the track, on a coarse grid
export class Site{
  constructor(){
    this.samples=[]
    for(let d=0;d<STAGE;d+=8){const p=roadPoint(d);this.samples.push([p.x,p.y,p.z,max(wallAt(d,-1),wallAt(d,1)),d])}
    this.taken=[]
  }
  // Nearest distance to the centre line, less the barrier, and the height.
  at(x,z){
    let best=1e9,clear=1e9,sum=0,w=0,road=0
    for(const s of this.samples){
      const q=(x-s[0])**2+(z-s[2])**2,g=1/((q+120)*(q+120))
      if(q<best){best=q;road=s[1]}
      const c=Math.sqrt(q)-s[3];if(c<clear)clear=c
      sum+=s[1]*g;w+=g
    }
    return {near:Math.sqrt(best),clear,y:sum/w,road}
  }
  reserve(d0,d1,l0,l1){for(let d=d0;d<=d1;d+=8)for(let l=min(l0,l1);l<=max(l0,l1)+1;l+=6){const p=roadPoint(d,l);this.taken.push([p.x,p.z])}}
  busy(x,z,r=9){return this.taken.some(t=>(t[0]-x)**2+(t[1]-z)**2<r*r)}
}
// The city is flat: its loop reaches out to where Sepang's hills begin.
const hills=(x,z)=>{if(onCity)return 0;const r=hypot(x+123,z+10);return smooth(520,2600,r)*(9*sin(x*.0021+1.3)*cos(z*.0017)+7*sin(x*.0009-z*.0013)+4)-smooth(1500,5600,r)*13}
export function land(material,site){
  const x0=-1240,x1=1000,z0=-1000,z1=980,step=14
  const nx=round((x1-x0)/step),nz=round((z1-z0)/step),pos=[],index=[]
  const level=(x,z)=>{const s=site.at(x,z);if(onCity&&s.clear<24)return min(s.y,s.road)-.9;return s.y-.75*(1-smooth(2,16,s.clear))-.12+smooth(20,160,s.clear)*(1.6*sin(x*.021)*sin(z*.017)+1.2)+hills(x,z)}
  const H=[]
  for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){const x=x0+i*step,z=z0+j*step,y=level(x,z);H.push(y);pos.push(x,y,z)}
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const a=j*(nx+1)+i;index.push(a,a+nx+1,a+1,a+1,a+nx+1,a+nx+2)}
  // Rings from the edge of the grid to the horizon.
  const edge=[]
  for(let i=0;i<nx;i++)edge.push(i)
  for(let j=0;j<nz;j++)edge.push(j*(nx+1)+nx)
  for(let i=nx;i>0;i--)edge.push(nz*(nx+1)+i)
  for(let j=nz;j>0;j--)edge.push(j*(nx+1))
  let last=edge
  for(const f of [1.25,1.7,2.5,4,6.2]){
    const ring=edge.map(k=>{
      const x=-120+(pos[k*3]+120)*f,z=-10+(pos[k*3+2]+10)*f
      pos.push(x,5+hills(x,z),z);return pos.length/3-1
    })
    for(let i=0;i<ring.length;i++){const j=(i+1)%ring.length;index.push(last[i],last[j],ring[i],last[j],ring[j],ring[i])}
    last=ring
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(new Float32Array(pos),3));g.setIndex(index);g.computeVertexNormals()
  const n=g.attributes.normal.array;for(let i=0;i<n.length;i+=3)if(n[i+1]<0){n[i]*=-1;n[i+1]*=-1;n[i+2]*=-1}
  const mesh=finish(new T.Mesh(g,material),1)
  mesh.renderOrder=20
  mesh.name='Land'
  const height=(x,z)=>{
    const u=(x-x0)/step,v=(z-z0)/step,i=floor(u),j=floor(v)
    if(i<0||j<0||i>=nx||j>=nz)return 5+hills(x,z)
    const a=j*(nx+1)+i,f=u-i,g=v-j
    return (H[a]*(1-f)+H[a+1]*f)*(1-g)+(H[a+nx+1]*(1-f)+H[a+nx+2]*f)*g
  }
  return {mesh,height}
}

// ---- rails, tyre walls, fences and hoardings
const stands=[ // from, to, side, first row, rows, canopy, double (faces both straights)
  {a:-90,b:462,side:-1,l:21,rows:17,roof:1},
  {a:560+LINE,b:660+LINE,side:-1,l:0,rows:12},
  {a:2480,b:2620,side:-1,l:0,rows:9},
  {a:5130,b:5300,side:1,l:0,rows:12,roof:0}
]
const PIT0=-110,PIT1=330
function barrier(add){
  const h=2,rubber=[.10,.10,.105]
  for(let i=0;i<STAGE/h-1;i++){
    const a=i*h,b=min(STAGE,a+h),out=add(a)
    for(const side of [-1,1]){
      const A=wallAt(a,side)-.1,B=wallAt(b,side)-.1
      const P=(d,l,y)=>roadPoint(d,side*l,y)
      const room=A-halfWidth(a,side)
      const da=mod(a+STAGE/2,STAGE)-STAGE/2
      const pits=side>0&&da>PIT0-60&&da<PIT1+60
      const stand=stands.some(s=>s.side===side&&da>s.a-14&&da<s.b+14)
      if(pits||stand&&room<14){
        // Smooth concrete wall with a painted top.
        out.quad(P(a,A,0),P(b,B,0),P(b,B,1.02),P(a,A,1.02),white,0)
        out.quad(P(a,A,1.02),P(b,B,1.02),P(b,B+.3,1.02),P(a,A+.3,1.02),red)
        out.quad(P(a,A+.3,-.4),P(b,B+.3,-.4),P(b,B+.3,1.02),P(a,A+.3,1.02),concrete)
      }else if(room>14){
        const block=floor(a/8)%2?[.62,.09,.07]:white
        out.quad(P(a,A,-.1),P(b,B,-.1),P(b,B,.78),P(a,A,.78),rubber,kinds.tyre,[[a,0],[b,0],[b,.78],[a,.78]])
        out.quad(P(a,A-.02,.78),P(b,B-.02,.78),P(b,B,1.12),P(a,A,1.12),block)
        out.quad(P(a,A,1.12),P(b,B,1.12),P(b,B+.75,1.12),P(a,A+.75,1.12),rubber)
      }else{
        out.quad(P(a,A,.12),P(b,B,.12),P(b,B,1.05),P(a,A,1.05),steel,kinds.rail,[[a,.12],[b,.12],[b,1.05],[a,1.05]])
        if(i%2===0)out.quad(P(a,A+.1,-.6),P(a+.16,A+.1,-.6),P(a+.16,A+.1,1.0),P(a,A+.1,1.0),grey)
      }
      if(stand||room>14){
        const f=(room>14&&!stand)?1.6:.3
        out.quad(P(a,A+f,.9),P(b,B+f,.9),P(b,B+f,3.9),P(a,A+f,3.9),steel,kinds.fence,[[a,0],[b,0],[b,3],[a,3]])
      }
    }
  }
}
function boards(add,random){
  // Hoardings on the outside of the faster stretches.
  for(let d=700;d<STAGE-400;d+=36){
    const side=random()<.5?-1:1
    if(abs(curve(d))>.006||random()<.35||wallAt(d,side)-halfWidth(d,side)>14)continue
    if(stands.some(s=>s.side===side&&d>s.a-30&&d<s.b+30))continue
    const l=side*(wallAt(d,side)+.35),out=add(d),e=6
    const p=[roadPoint(d+e*side,l,.15),roadPoint(d-e*side,l,.15),roadPoint(d-e*side,l,1.75),roadPoint(d+e*side,l,1.75)]
    out.sign('a'+floor(random()*6),...p)
  }
  // Countdown boards before the heavy stops.
  let last=-1e9
  for(let d=0;d<STAGE;d+=4){
    if(braking(d)<.55||d-last<330||d<300&&d>0)continue
    last=d
    let apex=d;while(abs(lineCurve(apex))<.012&&apex<d+220)apex+=3
    for(const [n,name] of [[150,'b150'],[100,'b100'],[50,'b50']]){
      const at=apex-n,k=lineCurve(apex)>0?-1:1,l=k*(halfWidth(at,k)+3.4),out=add(mod(at,STAGE)),w=.55
      const q=(o,y)=>roadPoint(at,l+o,y)
      out.sign(name,q(-w,.5),q(w,.5),q(w,2.7),q(-w,2.7))
      out.post(roadPoint(at+.12,l),.6,.12,grey)
    }
  }
  // Marshal posts with their orange boards.
  for(let d=240;d<STAGE-250;d+=310){
    const side=curve(d)>0?-1:1,l=side*(wallAt(d,side)+2.6),out=add(d)
    out.box(d-1.6,d+1.6,l-1.1,l+1.1,-.8,2.5,white,{top:red})
    const f=l-side*1.14,p=(o,y)=>roadPoint(d-o*side,f,y)
    out.sign('post',p(-.6,1.1),p(.6,1.1),p(.6,2.3),p(-.6,2.3))
  }
}

// ---- grandstands
function stand(add,site,{a,b,side,l,rows,roof}){
  const mid=(a+b)/2,base=l||0,first=d=>base||wallAt(d,side)+4.5
  const deep=.92,rise=.47,step=8
  const back=d=>first(d)+rows*deep
  for(let d=a;d<b-.1;d+=step){
    const e=min(b,d+step),out=add(mod(d,STAGE))
    const P=(s,x,y)=>roadPoint(s,side*x,y)
    const A=first(d),B=first(e)
    out.quad(P(d,A,-.8),P(e,B,-.8),P(e,B,2.1),P(d,A,2.1),concrete)
    const aisle=round((d-a)/step)%3===2
    for(let r=0;r<rows;r++){
      const y=2.1+r*rise,n0=A+r*deep,n1=B+r*deep
      const s=aisle?d+1.5:d
      if(aisle)out.quad(P(d,n0,y),P(d+1.5,n0,y),P(d+1.5,n0+deep,y+rise),P(d,n0+deep,y+rise),white)
      // One sloping strip per row; the shader seats the people on it.
      out.quad(P(s,n0,y),P(e,n1,y),P(e,n1+deep*.55,y+.98),P(s,n0+deep*.55,y+.98),seat,kinds.crowd,[[s,r],[e,r],[e,r+.97],[s,r+.97]])
      out.quad(P(s,n0+deep*.5,y+.05),P(e,n1+deep*.5,y+.05),P(e,n1+deep,y+rise),P(s,n0+deep,y+rise),concrete)
    }
    const H=2.1+rows*rise
    out.quad(P(d,A+rows*deep,-1.2),P(e,B+rows*deep,-1.2),P(e,B+rows*deep,H+1.1),P(d,A+rows*deep,H+1.1),white)
    if(d===a||e===b){const s=d===a?d:e,x=first(s);out.quad(P(s,x,-1),P(s,x+rows*deep,-1),P(s,x+rows*deep,H+1),P(s,x,2.1),white)}
  }
  site.reserve(a-8,b+8,side*(first(mid)-6),side*(back(mid)+4))
}
// Sepang is known for its stand under big leaf shaped canopies. Each one is
// a mast with a drooping six-petalled membrane.
function canopy(out,d,l,h,R){
  const c=roadPoint(d,l,0),y=c.y
  out.post({x:c.x,y:y-1,z:c.z},h+2.2,.62,white)
  const n=24,rings=[0,.34,.67,1]
  const at=(i,r)=>{
    const t=i*2*PI/n,petal=.80+.20*cos(t*6),q=R*r*(r>.5?1+(petal-1)*(r-.5)*2:1)
    return {x:c.x+cos(t)*q,y:y+h+1.9*(1-r)*(1-r)-.55*r*r+.5*cos(t*6)*r*r,z:c.z+sin(t)*q}
  }
  for(let i=0;i<n;i++)for(let k=0;k<3;k++)out.quad(at(i,rings[k]),at(i+1,rings[k]),at(i+1,rings[k+1]),at(i,rings[k+1]),[.86,.85,.80],kinds.cloth)
  for(let i=0;i<6;i++){ // stays from the mast to the petals
    const p=at(i*4,.9),q={x:c.x,y:y+h-2.6,z:c.z},w=.05
    out.quad({x:q.x,y:q.y-w,z:q.z},{x:p.x,y:p.y-w,z:p.z},{x:p.x,y:p.y+w,z:p.z},{x:q.x,y:q.y+w,z:q.z},steel)
  }
}
function centre(add,site){
  // Two rows of canopies over the double stand between the straights.
  for(let d=-78;d<=452;d+=25.5){
    canopy(add(mod(d,STAGE)),d,-30,15.2,13.6)
    canopy(add(mod(d+12.7,STAGE)),d+12.7,-49,17.6,13.6)
  }
  // The rear block, facing the back straight.
  const tall=2.1+17*.47
  for(let d=-90;d<462;d+=8){
    const e=min(462,d+8),out=add(mod(d,STAGE)),P=(s,x,y)=>roadPoint(s,-x,y)
    const aisle=round((d+90)/8)%3===2,s=aisle?d+1.5:d
    out.quad(P(d,36.7,tall+1.1),P(e,36.7,tall+1.1),P(e,42,tall+1.1),P(d,42,tall+1.1),concrete)
    for(let r=0;r<17;r++){
      const y=tall-r*.47,x=42+r*.92
      if(aisle)out.quad(P(d,x,y),P(d+1.5,x,y),P(d+1.5,x+.92,y-.47),P(d,x+.92,y-.47),white)
      out.quad(P(s,x+.4,y+.98),P(e,x+.4,y+.98),P(e,x+.92,y),P(s,x+.92,y),seat,kinds.crowd,[[s,r+.97],[e,r+.97],[e,r],[s,r]])
      out.quad(P(s,x,y+.05),P(e,x,y+.05),P(e,x+.92,y-.42),P(s,x+.92,y-.42),concrete)
    }
    out.quad(P(d,57.7,-1),P(e,57.7,-1),P(e,57.7,2.1),P(d,57.7,2.1),concrete)
  }
  site.reserve(-100,472,-16,-62)
}

// ---- pit lane, garages and race control on the right of the start straight
function pits(add,site){
  const wall=d=>wallAt(d,1)+.2,step=8
  for(let d=PIT0-90;d<PIT1+90;d+=step){
    const out=add(mod(d,STAGE)),e=d+step,P=(s,x,y)=>roadPoint(s,x,y)
    out.quad(P(d,wall(d),.03),P(e,wall(e),.03),P(e,32.4,.03),P(d,32.4,.03),[.33,.33,.335],kinds.tarmac)
    if(d>=PIT0&&d<PIT1){
      out.quad(P(d,20.3,.05),P(e,20.3,.05),P(e,20.45,.05),P(d,20.45,.05),white)
      out.quad(P(d,26.6,.05),P(e,26.6,.05),P(e,26.75,.05),P(d,26.75,.05),[.72,.55,.1])
    }
  }
  // Timing stands on the pit wall.
  for(let d=PIT0+20;d<PIT1-10;d+=32){
    const out=add(mod(d,STAGE)),x=wall(d)+1.2
    out.box(d,d+5,x+.3,x+1.6,0,1,navy);out.box(d-.4,d+5.4,x-.5,x+2.1,2.7,2.85,white)
    for(const q of [0,5])out.post(roadPoint(d+q,x+1.9),2.7,.1,grey)
  }
  const L=32.4,D=17,bays=[[.60,.08,.07],[.07,.13,.25],[.72,.55,.12],[.08,.36,.27],[.55,.56,.57],[.10,.36,.55]]
  for(let d=PIT0;d<PIT1-.1;d+=11){
    const out=add(mod(d,STAGE)),e=d+11,P=(s,x,y)=>roadPoint(s,x,y),i=round((d-PIT0)/11)
    // Ground floor: an open garage door, dark inside, and its coloured fascia.
    out.quad(P(d,L,0),P(d+.9,L,0),P(d+.9,L,4.2),P(d,L,4.2),white)
    out.quad(P(d+.9,L,3.3),P(e,L,3.3),P(e,L,4.2),P(d+.9,L,4.2),bays[floor(i/2)%6])
    if(i%5===3)out.quad(P(d+.9,L+.1,0),P(e,L+.1,0),P(e,L+.1,3.3),P(d+.9,L+.1,3.3),[.58,.59,.60],kinds.rail,[[d,0],[e,0],[e,3.3],[d,3.3]])
    else{
      out.quad(P(d+.9,L+6,0),P(e,L+6,0),P(e,L+6,3.3),P(d+.9,L+6,3.3),[.20,.21,.22])
      out.quad(P(d+.9,L,.04),P(e,L,.04),P(e,L+6,.04),P(d+.9,L+6,.04),[.42,.42,.42])
      out.quad(P(d+.9,L,0),P(d+.9,L+6,0),P(d+.9,L+6,3.3),P(d+.9,L,3.3),[.44,.45,.46])
      out.quad(P(e,L,0),P(e,L+6,0),P(e,L+6,3.3),P(e,L,3.3),[.44,.45,.46])
      out.quad(P(d+.9,L,3.3),P(e,L,3.3),P(e,L+6,3.3),P(d+.9,L+6,3.3),[.3,.3,.3])
      out.quad(P(d+3,L+5.9,2.7),P(e-2,L+5.9,2.7),P(e-2,L+5.9,2.9),P(d+3,L+5.9,2.9),[1,.98,.9],kinds.lamp,[[-1,0],[-1,0],[-1,0],[-1,0]])
    }
    // Two floors of suites with a terrace each.
    out.quad(P(d,L-1.6,4.2),P(e,L-1.6,4.2),P(e,L-1.6,5.1),P(d,L-1.6,5.1),white)
    out.quad(P(d,L-1.6,4.2),P(e,L-1.6,4.2),P(e,L+2.4,4.2),P(d,L+2.4,4.2),concrete)
    out.quad(P(d,L+2.4,4.2),P(e,L+2.4,4.2),P(e,L+2.4,7.9),P(d,L+2.4,7.9),[.10,.16,.19],kinds.glass,[[d,0],[e,0],[e,1],[d,1]])
    out.quad(P(d,L-1.6,7.9),P(e,L-1.6,7.9),P(e,L-1.6,8.9),P(d,L-1.6,8.9),white)
    out.quad(P(d,L-1.6,7.9),P(e,L-1.6,7.9),P(e,L+2.4,7.9),P(d,L+2.4,7.9),concrete)
    out.quad(P(d,L+2.4,7.9),P(e,L+2.4,7.9),P(e,L+2.4,11.4),P(d,L+2.4,11.4),[.10,.16,.19],kinds.glass,[[d,0],[e,0],[e,1],[d,1]])
    out.quad(P(d,L+D,-1),P(e,L+D,-1),P(e,L+D,11.4),P(d,L+D,11.4),white)
    // The roof turns up over the terrace.
    out.quad(P(d,L-3.4,12.5),P(e,L-3.4,12.5),P(e,L+3,11.5),P(d,L+3,11.5),white)
    out.quad(P(d,L+3,11.5),P(e,L+3,11.5),P(e,L+D+1,11.7),P(d,L+D+1,11.7),[.66,.66,.64])
    if(i%2===0)out.quad(P(d,L-1.5,4.2),P(d+.3,L-1.5,4.2),P(d+.3,L-1.5,12.1),P(d,L-1.5,12.1),white)
  }
  for(const d of [PIT0,PIT1]){const out=add(mod(d,STAGE)),P=(x,y)=>roadPoint(d,x,y);out.quad(P(L,0),P(L+D,0),P(L+D,11.6),P(L,11.6),white)}
  for(let d=PIT0+22;d<PIT1-60;d+=110){
    const out=add(mod(d,STAGE)),P=(s,y)=>roadPoint(s,L-1.68,y)
    out.sign('pits',P(d+11,8.02),P(d,8.02),P(d,8.82),P(d+11,8.82))
  }
  // Race control tower.
  const t=PIT1+16,out=add(mod(t,STAGE))
  out.box(t,t+15,L,L+14,-1,15,white);out.box(t-1.2,t+16.2,L-2,L+15,15,19,[.10,.16,.19],{kind:kinds.glass,top:white});out.box(t-2,t+17,L-3,L+16,19,19.6,white)
  const P=(s,y)=>roadPoint(s,L-.06,y)
  out.sign('tower',P(t+13.5,9),P(t+1.5,9),P(t+1.5,14),P(t+13.5,14))
  site.reserve(PIT0-100,PIT1+100,12,L+D+6)
}

// ---- start gantry with five red lights, and flags
function gantry(add){
  const d=LINE+1.5,out=add(d),hl=halfWidth(d,-1)+2.4,hr=halfWidth(d,1)+2.4
  for(const l of [-hl,hr])out.box(d-.45,d+.45,l-.45,l+.45,-.5,8.4,white,{top:grey})
  out.box(d-.5,d+.5,-hl,hr,6.6,8.7,navy)
  const F=(l,y)=>roadPoint(d-.54,l,y),B=(l,y)=>roadPoint(d+.54,l,y)
  out.sign('gantry',F(-6.6,6.8),F(6.6,6.8),F(6.6,8.45),F(-6.6,8.45))
  out.sign('gantry',B(6.6,6.8),B(-6.6,6.8),B(-6.6,8.45),B(6.6,8.45))
  // Chequers either side of the lamps on the way in.
  out.box(d-.5,d+.5,-hl+.5,hr-.5,5.05,6.6,navy)
  out.sign('finish',F(-hl+.5,5.08),F(hr-.5,5.08),F(hr-.5,6.56),F(-hl+.5,6.56))
  out.sign('finish',B(hr-.5,5.08),B(-hl+.5,5.08),B(-hl+.5,6.56),B(hr-.5,6.56))
  out.box(d-.8,d-.5,-2.3,2.3,3.95,5.08,dark)
  for(let i=0;i<5;i++)for(const y of [4.24,4.72]){
    const l=(i-2)*.86,q=[];for(let k=0;k<8;k++){const t=k*PI/4;q.push(roadPoint(d-.82,l+cos(t)*.2,y+.02+sin(t)*.2))}
    const uv=Array(4).fill([i,0])
    out.quad(q[0],q[1],q[2],q[3],[1,.09,.05],kinds.lamp,uv);out.quad(q[0],q[3],q[4],q[7],[1,.09,.05],kinds.lamp,uv);out.quad(q[4],q[5],q[6],q[7],[1,.09,.05],kinds.lamp,uv)
  }
  for(let i=0;i<16;i++){
    const s=-100+i*36,l=-(wallAt(s,-1)+2.4),o=add(mod(s,STAGE)),p=roadPoint(s,l)
    o.post({x:p.x,y:p.y-.5,z:p.z},8.6,.11,white)
    const w=2.6,q=(x,y,b)=>{const v=roadPoint(s+x,l+b,y);return v}
    o.sign('flag',q(.08,6.5,0),q(w,6.35,.28),q(w,7.72,.28),q(.08,7.9,0))
  }
}

// ---- trees, grouped so that whole groups can be skipped when out of view
// Crossed cards from the atlas, one mesh for each patch of ground.
export function grove(materials,cells){
  const root=new T.Group()
  const p=[],n=[],u=[]
  for(const [x,z] of [[1,0],[0,1]]){p.push(-.5*x,0,-.5*z,.5*x,0,.5*z,.5*x,1,.5*z,-.5*x,1,-.5*z);for(let i=0;i<4;i++)n.push(z,0,x);u.push(0,0,1,0,1,1,0,1)}
  const base={position:new T.BufferAttribute(new Float32Array(p),3),normal:new T.BufferAttribute(new Float32Array(n),3),uv:new T.BufferAttribute(new Float32Array(u),2)}
  const index=new T.BufferAttribute(new Uint16Array([0,1,2,0,2,3,4,5,6,4,6,7]),1)
  let count=0
  for(const list of cells.values()){
    const g=new T.InstancedBufferGeometry()
    for(const k in base)g.setAttribute(k,base[k])
    g.setIndex(index)
    const a=new Float32Array(list.length*4),b=new Float32Array(list.length*4),box=new T.Box3(),v=new T.Vector3()
    list.forEach((t,i)=>{a.set(t.slice(0,4),i*4);b.set(t.slice(4),i*4);box.expandByPoint(v.set(t[0],t[1],t[2]));box.expandByPoint(v.set(t[0],t[1]+t[3],t[2]))})
    g.setAttribute('root',new T.InstancedBufferAttribute(a,4));g.setAttribute('look',new T.InstancedBufferAttribute(b,4))
    g.instanceCount=list.length;count+=list.length
    g.boundingSphere=box.getBoundingSphere(new T.Sphere());g.boundingSphere.radius+=9
    const m=new T.Mesh(g,materials.tree)
    m.layers.set(3);m.matrixAutoUpdate=m.matrixWorldAutoUpdate=false;m.renderOrder=10
    root.add(m)
  }
  root.userData.count=count
  return root
}
function trees(materials,site,height,random){
  const cells=new Map()
  const plant=(x,z,h,row,s)=>{
    const key=floor(x/260)+','+floor(z/260)
    if(!cells.has(key))cells.set(key,[])
    cells.get(key).push([x,s-.35,z,h,floor(random()*4),row,random()*PI,.84+random()*.3])
  }
  for(let x=-1230;x<990;x+=13)for(let z=-990;z<970;z+=13){
    const s=site.at(x+3,z+3),c=s.clear
    if(c<9)continue
    const outside=c>200,far=c>90
    if(outside&&random()<.80||far&&random()<.55)continue
    // Estates of oil palm in rows, with stands of forest trees between.
    const grove=sin(x*.011+1)*cos(z*.013)+.5*sin(x*.004-z*.006)
    if(!far&&random()<(grove>-.2?.34:.72))continue
    const palm=grove>.05||outside&&random()<.6,j=palm?2.4:9
    const tx=x+(random()-.5)*j,tz=z+(random()-.5)*j,t=site.at(tx,tz)
    if(t.clear<8||site.busy(tx,tz,palm?10:13))continue
    const row=palm?4:[0,1,3,1,2][floor(random()*5)]
    plant(tx,tz,(palm?8.5+random()*4:row===2?8+random()*3:11+random()*8)*(outside?1.25:1),row,height(tx,tz))
  }
  return grove(materials,cells)
}

export function drawBoards(){return sheet()}
export function buildCircuit(materials){
  const random=dice(5543),root=new T.Group(),site=new Site()
  const parts=Array.from({length:SECTIONS},()=>new Solid())
  const add=d=>parts[min(SECTIONS-1,floor(mod(d,STAGE)/span))]
  root.add(ribbon(materials.track))
  barrier(add)
  for(const s of stands)stand(add,site,s)
  centre(add,site);pits(add,site);gantry(add);boards(add,random)
  const ground=land(materials.land,site)
  root.add(ground.mesh)
  const solids=new T.Group()
  for(const s of parts){const m=s.mesh(materials.solid);m.name='Trackside';solids.add(m)}
  root.add(solids)
  const wood=trees(materials,site,ground.height,random)
  root.add(wood)
  root.userData={solids,wood,track:root.children[0]}
  return root
}
