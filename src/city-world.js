// Kota KL after dark: the highway loop's walls, lamps, towers and neon, built
// when the page opens. Every building and every shop name is our own.
import * as T from 'three'
import {kinds} from './circuit-surface.js'
import {Site,Solid,SECTIONS,cells,dice,grove,land,mod,ribbon} from './circuit-world.js'
import {LINE,STAGE,curve,halfWidth,heading,roadPoint,wallAt} from './route.js'
const {abs,cos,sin,min,max,floor,ceil,round,hypot,PI}=Math
const span=STAGE/SECTIONS
export const LAMP_GAP=19

const concrete=[.42,.42,.43],dark=[.10,.105,.12],steel=[.45,.46,.48],white=[.7,.7,.7]
const neons=[[1,.16,.42],[.12,.75,1],[1,.62,.10],[.55,.28,1],[.16,1,.62],[1,.28,.16]]
const boards=['KLCC   2 KM','BUKIT BINTANG','BANGSAR   4 KM','CHERAS   KAJANG','PETALING JAYA','PUCHONG   18 KM']
const shops=['MAMAK 24 JAM','NASI KANDAR','TEH TARIK','KARAOKE','HOTEL SURIA','SATAY','DURIAN','KOPITIAM','ROTI CANAI','PASAR MALAM','JALAN JAUH','LAKSA']

// Lettering for signs over the road and on the buildings.
export function citySheet(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=1024
  const c=canvas.getContext('2d')
  c.fillStyle='#000';c.fillRect(0,0,1024,1024)
  const write=(key,cell,back,ink,text,size,glow)=>{
    cells[key]=cell
    const [x,y,w,h]=cell
    c.save();c.beginPath();c.rect(x,y,w,h);c.clip()
    c.fillStyle=back;c.fillRect(x,y,w,h)
    c.textAlign='center';c.textBaseline='middle'
    c.font='800 '+size+'px "Segoe UI",Arial,sans-serif'
    if(glow){
      c.strokeStyle=ink;c.lineWidth=5;c.strokeRect(x+9,y+9,w-18,h-18)
      c.shadowColor=ink;c.shadowBlur=20;c.fillStyle=ink;c.fillText(text,x+w/2,y+h/2+3,w-54)
      c.shadowBlur=0;c.fillStyle='#fff';c.globalAlpha=.75;c.fillText(text,x+w/2,y+h/2+3,w-54)
    }else{c.fillStyle=ink;c.fillText(text,x+w/2,y+h/2+3,w-40)}
    c.restore()
  }
  boards.forEach((t,i)=>write('b'+i,[(i%2)*512,floor(i/2)*100,512,96],i%3===1?'#14499c':'#0b6b45','#f4f6f2',t,54))
  shops.forEach((t,i)=>{const [r,g,b]=neons[i%6].map(v=>round(v*255));write('n'+i,[(i%4)*256,310+floor(i/4)*104,256,100],'#0b0a12','rgb('+[r,g,b]+')',t,38,true)})
  write('gantry',[0,640,1024,128],'#0c1020','#ffd35a','KOTA KL   JALAN JAUH',84)
  {
    cells.finish=[0,780,1024,100]
    for(let i=0;i<64;i++)for(let j=0;j<4;j++){c.fillStyle=(i+j)%2?'#101114':'#f4f2ea';c.fillRect(i*16,780+j*25,16,25)}
  }
  const texture=new T.CanvasTexture(canvas)
  texture.anisotropy=8;texture.generateMipmaps=true;texture.minFilter=T.LinearMipmapLinearFilter
  return texture
}

const glow=Array(4).fill([-1,0])
function neon(out,cell,a,b,c,d){
  const [x,y,w,h]=cells[cell],u0=(x+1)/1024,u1=(x+w-1)/1024,v0=1-(y+h-1)/1024,v1=1-(y+1)/1024
  out.quad(a,b,c,d,[1,1,1],kinds.neon,[[u0,v0],[u1,v0],[u1,v1],[u0,v1]])
}
// A block standing square to a direction, with windows on all four sides.
function tower(out,x,y,z,w,deep,h,turn,tone,{crown,base=-3}={}){
  const cs=cos(turn),sn=sin(turn),at=(u,v,t)=>({x:x+u*cs-v*sn,y:y+t,z:z+u*sn+v*cs})
  const r=[[-w/2,-deep/2],[w/2,-deep/2],[w/2,deep/2],[-w/2,deep/2]]
  const shift=floor(abs(x*7.3+z*3.1))%97*4
  for(let i=0;i<4;i++){
    const a=r[i],b=r[(i+1)%4],len=hypot(a[0]-b[0],a[1]-b[1]),u=shift+i*61
    out.quad(at(...a,base),at(...b,base),at(...b,h),at(...a,h),tone,kinds.tower,[[u,base],[u+len,base],[u+len,h],[u,h]])
    if(crown)out.quad(at(a[0]*1.01,a[1]*1.01,h-1.3),at(b[0]*1.01,b[1]*1.01,h-1.3),at(b[0]*1.01,b[1]*1.01,h-.5),at(a[0]*1.01,a[1]*1.01,h-.5),crown,kinds.lamp,glow)
  }
  out.quad(at(...r[0],h),at(...r[1],h),at(...r[2],h),at(...r[3],h),dark)
}
// A round tower as a prism, for the landmarks.
function prism(out,x,y,z,r0,r1,h0,h1,tone,kind=kinds.tower,n=12){
  const p=(i,r,h)=>({x:x+cos(i*2*PI/n)*r,y:y+h,z:z+sin(i*2*PI/n)*r}),w=2*PI*r0/n
  for(let i=0;i<n;i++)out.quad(p(i,r0,h0),p(i+1,r0,h0),p(i+1,r1,h1),p(i,r1,h1),tone,kind,kind===kinds.lamp?glow:[[i*w,h0],[i*w+w,h0],[i*w+w,h1],[i*w,h1]])
}

function walls(add){
  const h=6
  for(let d=0;d<STAGE-1;d+=h){
    const e=min(STAGE,d+h),out=add(d),i=round(d/h)
    for(const side of [-1,1]){
      const A=wallAt(d,side)-.1,P=(s,x,y)=>roadPoint(s,side*x,y)
      out.quad(P(d,A,-.1),P(e,A,-.1),P(e,A+.14,.5),P(d,A+.14,.5),concrete)
      out.quad(P(d,A+.14,.5),P(e,A+.14,.5),P(e,A+.2,1.1),P(d,A+.2,1.1),i%2?[.62,.10,.08]:white)
      out.quad(P(d,A+.2,1.1),P(e,A+.2,1.1),P(e,A+.55,1.1),P(d,A+.55,1.1),concrete)
      out.quad(P(d,A+.55,-2),P(e,A+.55,-2),P(e,A+.55,1.1),P(d,A+.55,1.1),concrete)
      // Chevrons of light on the outside of the tighter bends.
      if(i%2===0&&-side*curve(d)>.0065)out.quad(P(d+1,A-.02,.62),P(d+4,A-.02,.62),P(d+4,A-.02,.98),P(d+1,A-.02,.98),[1,.62,.10],kinds.lamp,glow)
    }
  }
}
function lamps(add){
  for(let i=0;i*LAMP_GAP<STAGE-8;i++){
    const d=(i+.5)*LAMP_GAP,side=i%2?1:-1,l=side*(wallAt(d,side)+.4),out=add(d)
    out.post(roadPoint(d,l,-.3),9.6,.16,steel)
    const P=(x,y,z)=>roadPoint(d+z,side*x,y),A=abs(l)
    out.quad(P(A,9.1,0),P(A-2.6,9.5,0),P(A-2.6,9.62,0),P(A,9.24,0),steel)
    out.quad(P(A-3.5,9.5,-.3),P(A-2.2,9.5,-.3),P(A-2.2,9.5,.3),P(A-3.5,9.5,.3),[1,.80,.50],kinds.lamp,glow)
    out.quad(P(A-3.5,9.5,-.3),P(A-2.2,9.5,-.3),P(A-2.2,9.68,-.3),P(A-3.5,9.68,-.3),[1,.80,.50],kinds.lamp,glow)
  }
}
function gantries(add){
  // Direction boards over the road, and the finish.
  for(let i=0,d=430;d<STAGE-250;d+=560,i++){
    if(abs(curve(d))>.004)continue
    const out=add(d),e=wallAt(d,1)+.7
    for(const l of [-e,e])out.box(d-.25,d+.25,l-.25,l+.25,-.5,8.2,steel)
    out.box(d-.18,d+.18,-e,e,7.4,7.8,steel)
    const F=(l,y)=>roadPoint(d-.3,l,y)
    neon(out,'b'+i%6,F(-6.3,5.7),F(-.4,5.7),F(-.4,7.15),F(-6.3,7.15))
    neon(out,'b'+(i+3)%6,F(.4,5.7),F(6.3,5.7),F(6.3,7.15),F(.4,7.15))
  }
  const d=LINE+1.5,out=add(d),e=wallAt(d,1)+.7,F=(l,y)=>roadPoint(d-.55,l,y)
  for(const l of [-e,e])out.box(d-.45,d+.45,l-.45,l+.45,-.5,8.6,dark)
  out.box(d-.5,d+.5,-e,e,5.1,8.7,dark)
  neon(out,'gantry',F(-6.6,6.8),F(6.6,6.8),F(6.6,8.45),F(-6.6,8.45))
  neon(out,'finish',F(-e+.6,5.15),F(e-.6,5.15),F(e-.6,6.5),F(-e+.6,6.5))
  out.box(d-.8,d-.5,-2.3,2.3,3.95,5.08,dark)
  for(let i=0;i<5;i++)for(const y of [4.24,4.72]){
    const l=(i-2)*.86,q=[];for(let k=0;k<8;k++){const t=k*PI/4;q.push(roadPoint(d-.82,l+cos(t)*.2,y+.02+sin(t)*.2))}
    const uv=Array(4).fill([i,0])
    out.quad(q[0],q[1],q[2],q[3],[1,.09,.05],kinds.lamp,uv);out.quad(q[0],q[3],q[4],q[7],[1,.09,.05],kinds.lamp,uv);out.quad(q[4],q[5],q[6],q[7],[1,.09,.05],kinds.lamp,uv)
  }
}
// The monorail keeps the road company for a kilometre, with one train out.
function monorail(add,site){
  const a=1880,b=2900,l=15.5
  for(let d=a;d<b;d+=8){
    const out=add(d),e=d+8
    out.box(d,e,l-.45,l+.45,9.2,10.7,concrete,{ends:false})
    if((d-a)%32===0)out.box(d-.7,d+.7,l-.7,l+.7,-2,9.2,concrete)
  }
  for(let i=0;i<4;i++){
    const d=2360+i*13,out=add(d)
    out.box(d,d+12.4,l-1.5,l+1.5,10.8,13.9,[.75,.12,.14],{kind:kinds.plain})
    for(const q of [l-1.52,l+1.52])out.quad(roadPoint(d+.6,q,12.1),roadPoint(d+11.8,q,12.1),roadPoint(d+11.8,q,13.2),roadPoint(d+.6,q,13.2),[1,.95,.78],kinds.lamp,glow)
  }
  site.reserve(a,b,8,20)
}
function towers(add,site,ground,random){
  const free=(x,z,r)=>site.at(x,z).clear>r&&!built.some(b=>hypot(b[0]-x,b[1]-z)<b[2]+r)
  const built=[]
  const facade=()=>{const k=.10+random()*.13,w=random();return [k*(.9+.3*w),k,k*(1.35-.35*w)]}
  // Shophouses and mid-rise blocks along the road.
  for(const side of [-1,1])for(let d=20;d<STAGE-20;){
    const w=15+random()*17,deep=14+random()*12,mid=d+w/2
    d+=w+2+(random()<.12?16:random()*3)
    const set=side>0&&mid>1850&&mid<2930?25:8+random()*5
    const l=side*(wallAt(mid,side)+set+deep/2),p=roadPoint(mid,l),r=max(w,deep)*.5
    if(!free(p.x,p.z,r*.86))continue
    const tall=random(),h=tall<.55?11+random()*12:tall<.9?26+random()*34:62+random()*44
    const y=ground(p.x,p.z),turn=heading(mid)-PI/2,out=add(mid)
    tower(out,p.x,y,p.z,w,deep,h,turn,facade(),{crown:random()<.42?neons[floor(random()*6)]:null})
    built.push([p.x,p.z,r*.8])
    const face=side*(wallAt(mid,side)+set-.35),i=floor(random()*12)
    if(random()<.62){ // a neon sign flat on the front
      const s=min(w*.42,5.4),y0=4.4+random()*3,Q=(o,t)=>{const v=roadPoint(mid+o*-side,face);return {x:v.x,y:y+t,z:v.z}}
      neon(out,'n'+i,Q(-s,y0),Q(s,y0),Q(s,y0+s*.78),Q(-s,y0+s*.78))
    }
    if(random()<.5){ // and a strip of light down one corner
      const c=neons[floor(random()*6)],o=(w/2-.4)*(random()<.5?-1:1),Q=(k,t)=>{const v=roadPoint(mid+o+k,face);return {x:v.x,y:y+t,z:v.z}}
      out.quad(Q(-.2,3),Q(.2,3),Q(.2,h-1),Q(-.2,h-1),c,kinds.lamp,glow)
    }
  }
  // Taller towers behind, thinning out towards the edge of the map.
  for(let n=0;n<900;n++){
    const x=-1080+random()*1960,z=-960+random()*1880,w=20+random()*18,deep=20+random()*18
    const s=site.at(x,z)
    if(s.clear<32||!free(x,z,17))continue
    const near=max(0,1-hypot(x-250,z+350)/900),h=24+random()*46+near*random()*110
    const out=add(s.d??0)
    tower(out,x,ground(x,z),z,w,deep,h,random()*PI,facade(),{crown:random()<.3?neons[floor(random()*6)]:null})
    if(h>95){const y=ground(x,z);prism(out,x,y,z,.7,.12,h,h+18+random()*14,steel,kinds.plain,4);prism(out,x,y,z,.5,.5,h+17,h+18,[1,.12,.08],kinds.lamp,6)}
    built.push([x,z,max(w,deep)*.62])
  }
  // A ring of skyline far beyond the land.
  for(let n=0;n<190;n++){
    const a=random()*2*PI,r=1330+random()*900,x=-120+cos(a)*r,z=-10+sin(a)*r*.92
    tower(add(mod(n*29,STAGE)),x,-6,z,34+random()*40,34,30+random()*random()*150,a,facade())
  }
}
// Two slim towers joined by a bridge, straight ahead from the start, and a
// needle with a pod inside the loop.
function landmarks(add,site,ground){
  const x0=-52,z0=-1120,y=ground(x0,z0),out=add(300),pale=[.34,.36,.40]
  for(const s of [-1,1]){
    const x=x0+s*36,z=z0+s*6
    let h=0
    for(const [r,t] of [[21,92],[18.6,136],[15.6,166],[11.6,188],[7,204]]){prism(out,x,y,z,r,r*.985,h-4,t,pale,kinds.tower,16);prism(out,x,y,z,r*1.03,r*1.03,t-1.4,t-.4,[.95,.97,1],kinds.lamp,16);h=t}
    prism(out,x,y,z,3.4,.3,204,252,[.8,.84,.9],kinds.lamp,8)
  }
  for(const h of [96,101]){
    const P=(u,v,t)=>({x:x0+u,y:y+t,z:z0+u/6+v})
    out.quad(P(-17,-2.4,h),P(17,-2.4,h),P(17,-2.4,h+3.6),P(-17,-2.4,h+3.6),[1,.96,.86],kinds.lamp,glow)
    out.quad(P(-17,2.4,h),P(17,2.4,h),P(17,2.4,h+3.6),P(-17,2.4,h+3.6),[1,.96,.86],kinds.lamp,glow)
    out.quad(P(-17,-2.4,h),P(17,-2.4,h),P(17,2.4,h),P(-17,2.4,h),steel)
  }
  const nx=390,nz=-330,ny=ground(nx,nz),o=add(1500)
  prism(o,nx,ny,nz,7,4.4,-4,150,[.30,.30,.33],kinds.plain,14)
  prism(o,nx,ny,nz,4.4,15,146,160,[.4,.4,.43],kinds.tower,18);prism(o,nx,ny,nz,15,15,160,166,[.4,.4,.43],kinds.tower,18)
  prism(o,nx,ny,nz,15.2,15.2,166,167.4,[.55,.28,1],kinds.lamp,18);prism(o,nx,ny,nz,15,4,167.4,178,[.3,.3,.34],kinds.plain,18)
  prism(o,nx,ny,nz,2,.3,178,236,[1,.30,.42],kinds.lamp,8)
}
// Palms in a strip between the wall and the first buildings.
function palms(site,ground,random){
  const cells=new Map()
  for(const side of [-1,1])for(let d=30;d<STAGE-30;d+=17+random()*16){
    if(side>0&&d>1840&&d<2940)continue
    const p=roadPoint(d,side*(wallAt(d,side)+3.4+random()*2)),key=floor(p.x/260)+','+floor(p.z/260)
    if(!cells.has(key))cells.set(key,[])
    cells.get(key).push([p.x,ground(p.x,p.z)-.3,p.z,8+random()*3.5,floor(random()*4),4,random()*PI,1.1+random()*.5])
  }
  return cells
}
export function buildCity(materials){
  const random=dice(2057),root=new T.Group(),site=new Site()
  const parts=Array.from({length:SECTIONS},()=>new Solid())
  const add=d=>parts[min(SECTIONS-1,floor(mod(d,STAGE)/span))]
  root.add(ribbon(materials.track))
  const ground=land(materials.land,site)
  root.add(ground.mesh)
  walls(add);lamps(add);gantries(add);monorail(add,site)
  landmarks(add,site,ground.height)
  towers(add,site,ground.height,random)
  const solids=new T.Group()
  for(const s of parts){const m=s.mesh(materials.solid);m.name='City';solids.add(m)}
  root.add(solids)
  const wood=grove(materials,palms(site,ground.height,random))
  root.add(wood)
  root.userData={solids,wood,track:root.children[0]}
  return root
}
