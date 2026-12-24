// Replaces the five European tree meshes of pass.bin with Malaysian ones.
//   node tools/hutan/build.mjs <original pass.bin> [output]
// 0 meranti (buttressed, high domed crown)   1 ketapang (flat tiers)
// 2 bamboo clump   3 tall forest tree   4 oil palm
// Rocks and scree are copied through untouched.
import {readFileSync,writeFileSync} from 'node:fs'
import {Vector3 as V} from 'three'
import {fileURLToPath} from 'node:url'

const TAU=Math.PI*2,{sin,cos,min,max,abs}=Math
const mix=(a,b,t)=>a+(b-a)*t
function rngOf(seed){let s=seed>>>0;return ()=>{s=s+0x6d2b79f5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}

export class Tree{
  constructor(seed){
    this.r=rngOf(seed);this.v=[];this.i=[]
    this.u=(a,b)=>mix(a,b,this.r())
  }
  get n(){return this.v.length/12}
  // Rings with a duplicated seam and rising v, as the middle-distance
  // simplifier expects. radius(k,angle) may flute the base.
  tube(pts,radius,sides,{shade=1,kind=0,ao=()=>1,flex=()=>0,scale=.36}={}){
    let side=new V(1,0,0),v=0
    const base=this.n,rings=pts.length
    for(let k=0;k<rings;k++){
      const t=pts[min(k+1,rings-1)].clone().sub(pts[max(k-1,0)]).normalize()
      side.addScaledVector(t,-side.dot(t))
      if(side.lengthSq()<1e-4)side.set(0,0,1).addScaledVector(t,-t.z)
      side.normalize()
      const up=t.clone().cross(side)
      if(k)v+=pts[k].distanceTo(pts[k-1])*scale
      for(let j=0;j<=sides;j++){
        const a=(j%sides)/sides*TAU,r=radius(k,a)
        const n=side.clone().multiplyScalar(cos(a)).addScaledVector(up,sin(a))
        const p=pts[k].clone().addScaledVector(n,r)
        this.v.push(p.x,p.y,p.z,n.x,n.y,n.z,j/sides,v+.012,kind,ao(k),shade,flex(k))
      }
      if(k)for(let j=0;j<sides;j++){
        const a=base+(k-1)*(sides+1)+j,b=a+sides+1
        this.i.push(a,b,b+1,b+1,a+1,a)
      }
    }
  }
  quad(c,n,uv,ao,shade,flex){
    const b=this.n
    for(let k=0;k<4;k++)this.v.push(c[k].x,c[k].y,c[k].z,n[k].x,n[k].y,n[k].z,uv[k][0],uv[k][1],2,ao[k>>1],shade,flex[k>>1])
    this.i.push(b,b+1,b+3,b+3,b+2,b)
  }
  // A leader and an optional fork growing from the same point.
  spray(root,dir,L,W,cell,{ao=[.6,.95],shade=1,fork=true,heart=null}={}){
    dir=dir.clone().normalize()
    const roll=this.u(-.9,.9)
    const base=new V(0,1,0).cross(dir);if(base.lengthSq()<.01)base.set(1,0,0)
    base.normalize()
    const make=(d,angle,l,w,f)=>{
      const s=base.clone().applyAxisAngle(d,angle),u0=(cell%4)*.25+.0012,v0=.75-(cell>>2)*.25+.0012
      const tip=root.clone().addScaledVector(d,l)
      const c=[root.clone().addScaledVector(s,-w/2),root.clone().addScaledVector(s,w/2),tip.clone().addScaledVector(s,-w/2),tip.clone().addScaledVector(s,w/2)]
      const face=d.clone().cross(s);if(face.y<0)face.negate()
      const n=c.map(p=>{
        const o=heart?p.clone().sub(heart).normalize():d.clone()
        return o.multiplyScalar(.85).addScaledVector(face,.6).add(new V(0,.25,0)).normalize()
      })
      this.quad(c,n,[[u0,v0],[u0+.2476,v0],[u0,v0+.2476],[u0+.2476,v0+.2476]],ao,shade,[0,f])
    }
    make(dir,roll,L,W,1)
    if(fork){
      const d=dir.clone().addScaledVector(base,this.u(-.5,.5)).add(new V(0,this.u(-.2,.35),0)).normalize()
      make(d,roll+this.u(1.1,1.9),L*this.u(.84,1),W*.92,.713)
    }
  }
}
export const polar=(a,e)=>new V(cos(a)*cos(e),sin(e),sin(a)*cos(e))
const line=(a,d,L,n,bend)=>Array.from({length:n},(_,k)=>{const t=k/(n-1);return a.clone().addScaledVector(d,L*t).add(new V(0,bend*t*t*L,0))})

function bole(t,H,r0,r1,lean,rings,flutes,spread,opts={}){
  const phase=t.u(0,TAU),bx=cos(phase)*lean,bz=sin(phase)*lean
  const at=y=>{const k=max(0,y)/H;return new V(bx*k*k+.18*sin(k*5)*lean,y,bz*k*k+.18*cos(k*4)*lean-.18*lean)}
  // short steps through the root flare, longer ones up the clear bole
  const ys=Array.from({length:rings},(_,k)=>k<5?[-1,-.35,.35,1.15,2.3][k]:mix(2.3,H,(k-4)/(rings-5)))
  const rad=(k,a)=>{
    const y=ys[k],core=mix(r0,r1,max(0,y)/H)
    const flare=max(0,1-(y+.35)/3.1)**2.1
    return core*(1+.1*flare)+spread*flare*(.12+.88*max(0,cos(a*flutes))**1.6)
  }
  t.tube(ys.map(at),rad,18,{shade:opts.shade??1,ao:k=>ys[k]<0?.5:min(1,.66+ys[k]*.1)*(1-.3*max(0,(ys[k]/H-.62)/.38)),...opts})
  return {at,radius:y=>mix(r0,r1,max(0,y)/H)}
}
function limb(t,stem,y,a,e,L,r,shade,bend=.12){
  const from=stem.at(y),d=polar(a,e)
  const pts=line(from,d,L,5,bend)
  t.tube(pts,k=>r*mix(1,.3,k/4),6,{shade,ao:k=>mix(.62,.8,k/4)})
  return pts
}
function twig(t,pts,at,d,L,r,shade){
  const f=at*(pts.length-1),k=min(pts.length-2,Math.floor(f)),from=pts[k].clone().lerp(pts[k+1],f-k)
  const q=line(from,d,L,3,.08)
  t.tube(q,j=>r*[1,.7,.35][j],4,{shade,ao:()=>.72})
  return q[2]
}
// Rounded cushion of leaves: the billowing crowns of the forest canopy.
function cushion(t,c,R,count,cell,size,heart,shade,flat=.62){
  for(let k=0;k<count;k++){
    const z=1-(k+.5)/count*1.35,a=k*2.39996+t.u(-.3,.3),q=Math.sqrt(max(0,1-z*z))
    const d=new V(cos(a)*q,z*flat+.05,sin(a)*q)
    const root=c.clone().add(d.clone().multiplyScalar(R*t.u(.05,.42)))
    const out=d.clone().add(new V(t.u(-.2,.2),t.u(-.1,.2),t.u(-.2,.2)))
    const L=size*t.u(.86,1.16),high=.5+.5*d.y
    t.spray(root,out,L,L*.96,typeof cell==='function'?cell():cell,{ao:[mix(.5,.7,high),mix(.82,1.06,high)],shade:shade*t.u(.93,1.08),heart})
  }
}

function meranti(){
  const t=new Tree(1207),H=20.5,s=bole(t,H,.47,.2,.7,15,5,.95)
  for(let k=0;k<17;k++){
    const f=k/16,y=mix(10.6,19.9,f**.85),a=k*2.39996+.4,e=mix(.42,1.12,f)
    const L=mix(5.2,2.7,f**1.5)*t.u(.88,1.1),shade=t.u(.88,1.1)
    const pts=limb(t,s,y,a,e,L,mix(.17,.1,f),shade)
    const heart=new V(s.at(y).x,y-1.5,s.at(y).z),cell=()=>t.r()<.75?0:3
    cushion(t,pts[4],1.7,10,cell,1.85,heart,shade)
    for(const w of [-1,1]){
      const at=t.u(.42,.62)
      cushion(t,twig(t,pts,at,polar(a+w*t.u(.75,1.05),e*.7+.1),L*.46,.06,shade),1.5,8,cell,1.75,heart,shade)
    }
  }
  return t
}
function ketapang(){
  const t=new Tree(441),H=16,s=bole(t,H,.36,.1,.5,14,4,.5)
  const tiers=[[6.7,5,5.6],[8.1,5,5.9],[9.5,5,5.2],[11.2,5,4.6],[12.8,4,3.8],[14.3,4,2.9],[15.4,3,1.8]]
  for(const [j,[y,n,R]] of tiers.entries())for(let k=0;k<n;k++){
    const a=k/n*TAU+j*1.3+t.u(-.3,.3),L=R*t.u(.68,1.12),shade=t.u(.86,1.14)
    const h=y+t.u(-.75,.75),pts=limb(t,s,h,a,t.u(.12,.4)+.06*j,L,mix(.13,.06,j/6),shade,.05)
    const heart=new V(s.at(y).x,y-3,s.at(y).z)
    const flat=(c,m,R)=>cushion(t,c,R,m,()=>t.r()<.75?1:0,1.62,heart,shade,.42)
    flat(pts[4],6,1.35)
    if(L>3.2)flat(pts[2].clone().add(new V(0,.2,0)),4,1.2)
    if(L>2)for(const w of [-1,1])flat(twig(t,pts,t.u(.4,.6),polar(a+w*t.u(.65,1),t.u(.1,.4)),L*.45,.045,shade),4,1.2)
  }
  cushion(t,s.at(16),1.2,8,1,1.5,new V(0,13,0),1)
  return t
}
function buluh(){
  const t=new Tree(90210),kind=1.3
  // A trunk-sized core of packed culms, then the arching ones around it.
  for(let k=0;k<30;k++){
    const ring=k<6?.22:k<16?.6:1.05,a=k*2.39996,H=k<16?t.u(12.5,15.4):t.u(9.5,13.6)
    const out=polar(a+t.u(-.3,.3),0),lean=t.u(.9,1.9)*(ring+.5)*(k<6?.8:1),droop=t.u(.7,2.1)
    const from=out.clone().multiplyScalar(ring*t.u(.8,1.1))
    const at=q=>from.clone().addScaledVector(out,lean*q+lean*1.25*q**3).add(new V(0,-.7+(H+.7)*q-droop*q**4,0))
    const shade=t.u(.8,1.16),r=t.u(.05,.072)
    t.tube(Array.from({length:7},(_,j)=>at(j/6)),j=>r*[1,1,.96,.85,.66,.42,.14][j],5,{shade,kind,ao:j=>[.42,.6,.78,.8,.85,.95,1][j],scale:1})
    const heart=new V(0,H*.55,0),m=k<16?9:8
    for(let j=0;j<m;j++){
      const q=mix(.36,.99,(j+t.r()*.6)/m),p=at(q),b=a+j*2.39996+t.u(-.5,.5)
      const d=polar(b,t.u(-.12,.5)).addScaledVector(out,.45)
      if(q>.88)d.copy(out).add(new V(0,-.12,0))
      const L=t.u(1.5,2.05)*(q>.88?1.1:1)
      t.spray(p,d,L,L*.92,2,{ao:[mix(.46,.7,q),mix(.72,1.03,q)],shade:shade*.98,heart,fork:true})
    }
  }
  return t
}
function rimba(){
  const t=new Tree(5150),H=23.2,s=bole(t,H,.42,.15,.6,15,6,.72,{shade:.94})
  for(let k=0;k<21;k++){
    const f=k/20,y=mix(8.4,22.6,f**.9),a=k*2.39996+1.2,e=mix(.34,1.16,f**1.2)
    const L=(f<.45?mix(3.3,4.6,f/.45):mix(4.6,2.4,((f-.45)/.55)**1.5))*t.u(.84,1.14),shade=t.u(.86,1.12)
    const pts=limb(t,s,y,a,e,L,mix(.13,.07,f),shade)
    const heart=new V(s.at(y).x,y-1.4,s.at(y).z)
    const cell=()=>t.r()<.76?4:3
    cushion(t,pts[4],1.65,9,cell,1.85,heart,shade,.72)
    for(const w of [-1,1])cushion(t,twig(t,pts,t.u(.4,.6),polar(a+w*t.u(.7,1.05),e*.6+.15),L*.48,.05,shade),1.4,6,cell,1.75,heart,shade,.72)
  }
  return t
}
function sawit(){
  const t=new Tree(68),H=6.7
  const ys=Array.from({length:13},(_,k)=>k?mix(0,H,(k-1)/11):-.7)
  // The spiralled stubs of pruned fronds leave a stout, stepped trunk.
  t.tube(ys.map(y=>new V(.05*sin(y*.7),y,.05*cos(y*.6))),(k,a)=>(k<2?.47:.38+.09*(k%2))*(1+.11*cos(a*6+k*1.1)),18,{ao:k=>k<2?.5:mix(.8,.5,(k/12)**2),scale:.7})
  const top=new V(0,H-.12,0)
  for(let k=0;k<44;k++){
    const age=k/43,a=k*2.39996,e=mix(1.42,-.42,age**.86)+t.u(-.07,.07),L=mix(4.1,5.25,min(1,age*3))*t.u(.92,1.06)
    const out=polar(a,0),shade=mix(1.12,.74,age)*t.u(.94,1.06),W=1.28*t.u(.9,1.08)
    const from=top.clone().addScaledVector(out,.2+.16*age).add(new V(0,.45-age*.7,0))
    const N=4,spine=[from.clone()],dirs=[]
    let el=e
    for(let j=0;j<N;j++){
      const d=polar(a,el);dirs.push(d)
      spine.push(spine[j].clone().addScaledVector(d,L/N))
      el-=mix(.16,.42,j/3)*mix(.75,1,min(1,age*2))*(el<-.6?.35:1)
    }
    const across=new V(-sin(a),0,cos(a)),u0=.25+.0012,v0=.5+.0012
    const twist=t.u(-.35,.35)
    for(const w of [-1,1]){
      for(let j=0;j<N;j++){
        const uv=(x,q)=>[u0+(.5+x*.5)*.2476,v0+q*.2476]
        const wing=(i)=>{
          const d=dirs[min(i,N-1)].clone().add(dirs[max(i-1,0)]).normalize()
          const up=across.clone().cross(d).normalize();if(up.y<0)up.negate()
          const x=across.clone().multiplyScalar(w*cos(twist*w-.42)).addScaledVector(up,sin(twist*w-.42))
          return {p:spine[i].clone().addScaledVector(x,W),n:up.clone().addScaledVector(across,w*.35).addScaledVector(out,.25).normalize()}
        }
        const A=wing(j),B=wing(j+1),q0=j/N,q1=(j+1)/N
        t.quad([spine[j],A.p,spine[j+1],B.p],[A.n,A.n,B.n,B.n],[uv(0,q0),uv(w,q0),uv(0,q1),uv(w,q1)],
          [mix(.42,1,q0**.6)*mix(1,.82,age),mix(.42,1,q1**.6)*mix(1,.82,age)],shade,[1,1])
      }
    }
  }
  return t
}

export const makers=[meranti,ketapang,buluh,rimba,sawit]
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const source=readFileSync(process.argv[2]),out=[]
  let p=0
  for(let id=0;id<11;id++){
    const n=source.readUInt32LE(p),i=source.readUInt32LE(p+4),size=8+n*48+i*4
    if(id>=5)out.push(source.subarray(p,p+size))
    else{
      const t=makers[id](),head=Buffer.alloc(8)
      head.writeUInt32LE(t.n,0);head.writeUInt32LE(t.i.length,4)
      const v=new Float32Array(t.v)
      if(!v.every(Number.isFinite))throw Error('Bad vertex in tree '+id)
      out.push(head,Buffer.from(v.buffer),Buffer.from(new Uint32Array(t.i).buffer))
      const b=[0,1,2].map(q=>{let a=9,z=-9;for(let j=q;j<v.length;j+=12){a=min(a,v[j]);z=max(z,v[j])}return a.toFixed(2)+'..'+z.toFixed(2)})
      console.log(makers[id].name,t.n,'vertices',t.i.length/3,'triangles',b.join('  '))
    }
    p+=size
  }
  writeFileSync(process.argv[3]??new URL('../../public/models/pass.bin',import.meta.url),Buffer.concat(out))
}
