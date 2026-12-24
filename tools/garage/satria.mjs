// Satria Neo S2000 rally car -> 8.car, 8-lite.car and the triangle list that satria-skin.py needs
// BUILD=dir node satria.mjs model.glb
import {writeFileSync} from 'fs'
import {load} from './load.mjs'
import {pick,bounds,outside,plate,face,build,preview} from './pack.mjs'
const OUT=new URL('../../public/models/',import.meta.url).pathname
const {parts}=load(process.argv[2])
const LIFT=.5345,ZS=.0885
// The source file holds the main shell and its lamps as a mirror image of the
// doors, bonnet and bumpers, so panels miss each other by up to 4 cm. Turn it
// back, then square the car up: its axles sit half a degree off the centre line.
for(const p of parts)if(p.flip)for(let k=0;k<p.pos.length;k+=3){p.pos[k]*=-1;p.nor[k]*=-1}
{
  const c=[1,-1].map(end=>{const t=parts.filter(p=>p.mat===7).map(p=>bounds(p)).filter(b=>(b[0][2]+b[1][2])*end>0).map(b=>[0,1,2].map(q=>(b[0][q]+b[1][q])/2));return [(t[0][0]+t[1][0])/2,(t[0][2]+t[1][2])/2]})
  const slope=(c[0][0]-c[1][0])/(c[0][1]-c[1][1]),x0=c[0][0]-slope*c[0][1],a=Math.atan(slope),co=Math.cos(a),si=Math.sin(a)
  console.log('turned',a*57.3,'moved',x0)
  for(const p of parts)for(let k=0;k<p.pos.length;k+=3){const x=p.pos[k]-x0,z=p.pos[k+2],u=p.nor[k],w=p.nor[k+2];p.pos[k]=co*x-si*z;p.pos[k+2]=si*x+co*z;p.nor[k]=co*u-si*w;p.nor[k+2]=si*u+co*w}
}
for(const p of parts){const b=bounds(p);if(p.idx.length>300)console.log(p.name.padEnd(36),((b[0][0]+b[1][0])/2).toFixed(4),b.map(v=>v.map(x=>x.toFixed(3)).join()).join(' | '))}
for(const [i,p] of parts.entries()){p.i=i;for(let k=0;k<p.pos.length;k+=3){p.pos[k]=-p.pos[k];p.pos[k+1]+=LIFT;p.pos[k+2]=ZS-p.pos[k+2];p.nor[k]*=-1;p.nor[k+2]*=-1}for(let k=0;k<p.uv.length;k++)p.uv[k]-=Math.floor(p.uv[k]-1e-6)}
// Atlas position of each source image: x, y, width, height (0..1).
const place={0:[0,0,.75,1],1:[.75,0,.25,1/3],2:[.75,1/3,.25,1/3],6:[.75,2/3,.25,1/3]}
const mid=b=>[0,1,2].map(q=>(b[0][q]+b[1][q])/2)
const tyres=parts.filter(p=>p.mat===7).map(p=>({p,b:bounds(p)})),rear=tyres.find(t=>t.b[0][0]>0&&t.b[0][2]>0),front=tyres.find(t=>t.b[0][0]>0&&t.b[0][2]<0)
const R=mid(rear.b),F=mid(front.b),radius=(rear.b[1][1]-rear.b[0][1])/2
F[0]=R[0]=(F[0]+R[0]-mid(tyres.find(t=>t.b[0][0]<0&&t.b[0][2]>0).b)[0]-mid(tyres.find(t=>t.b[0][0]<0&&t.b[0][2]<0).b)[0])/4
F[1]=R[1]=radius
console.log({R,F,radius})
// The bonnet's own edge runs right beside the badge on the image.
const badge=(u,name='')=>u[0]>(/bonnet/.test(name)?.535:.514)&&u[0]<.58&&u[1]>.165&&u[1]<.245
// The maker's shields on the nose and the boot are loose pieces: face and rim.
function shields(p){
  const n=p.pos.length/3,up=Int32Array.from({length:n},(_,i)=>i),root=a=>{while(up[a]!==a)a=up[a]=up[up[a]];return a},at=new Map()
  for(let i=0;i<n;i++){const k=[0,1,2].map(q=>Math.round(p.pos[i*3+q]*5000)).join();at.has(k)?up[root(i)]=root(at.get(k)):at.set(k,i)}
  for(let k=0;k<p.idx.length;k+=3){up[root(p.idx[k])]=root(p.idx[k+1]);up[root(p.idx[k+1])]=root(p.idx[k+2])}
  const hit=new Set();for(const i of p.idx)if(badge([p.uv[i*2],p.uv[i*2+1]],p.name))hit.add(root(i))
  const out=new Set();for(let k=0;k<p.idx.length;k+=3)if(hit.has(root(p.idx[k])))out.add(k/3)
  console.log(p.name,'shield triangles',out.size,'of',p.idx.length/3)
  return out.size<200?out:new Set()
}
let groups=[]
const wheelCentre=mid(rear.b)
for(const p of parts){
  if(p.mat===3)continue
  if(p.mat===7||p.mat===6){
    if(p.i!==rear.p.i&&!(p.mat===6&&bounds(p)[0][0]>0&&bounds(p)[0][2]>0))continue
    groups.push(pick(p,()=>true,{shift:wheelCentre,tag:p.mat===7?6:23,kind:'wheel',mat:p.mat,weight:p.mat===7?1:1.2}));continue
  }
  if(p.mat===1){
    // Flat grey areas are glazing. The covers over the headlamps are left off
    // because the lamps behind them are modelled.
    const bonnet=/bonnet/.test(p.name),lamp=(y,z,u)=>z>1.4&&y<1&&u[0]<.45&&u[1]>.62&&u[1]<.84
    const pane=(x,y,z,u)=>!bonnet&&y>.93&&!lamp(y,z,u)
    const cover=(x,y,z)=>z<-1.35&&y>.55&&y<.86&&Math.abs(x)>.3
    groups.push(pick(p,pane,{tag:1,kind:'body',mat:1}))
    groups.push(pick(p,(x,y,z,u)=>lamp(y,z,u),{tag:22,kind:'body',mat:1}))
    groups.push(pick(p,(x,y,z,u)=>!pane(x,y,z,u)&&!lamp(y,z,u)&&!cover(x,y,z),{tag:23,kind:'body',mat:1}))
    continue
  }
  if(p.mat===4||p.mat===5){groups.push(pick(p,()=>true,{tag:p.mat===4?8:21,kind:'body',mat:p.mat}));continue}
  const shield=p.mat===0?shields(p):new Set()
  // Wiper arms are plain black, not body colour. The intake keeps its own mesh.
  const wiper=(x,y,z)=>/^chassis/.test(p.name)&&z>-.98&&z<-.45&&y>.95&&Math.abs(x)<.62
  const roof=u=>u[0]>.28&&u[0]<.485&&u[1]>.43&&u[1]<.77
  const scoop=(x,y,z,u)=>Math.abs(x)<.2&&y>1.38&&z<.35&&!roof(u)
  if(p.mat===0)groups.push(pick(p,(x,y,z,u,k)=>!shield.has(k)&&!badge(u,p.name)&&(wiper(x,y,z)||scoop(x,y,z,u)),{tag:3,kind:'body',mat:p.mat}))
  groups.push(pick(p,(x,y,z,u,k)=>!(p.mat===0&&(shield.has(k)||badge(u,p.name)||wiper(x,y,z)||scoop(x,y,z,u))),{tag:p.mat===2?22:23,kind:'body',mat:p.mat}))
}
groups=groups.filter(Boolean)
const body=outside('satria',groups.filter(g=>g.kind==='body')),rest=groups.filter(g=>g.kind!=='body')
console.log('visible',body.reduce((n,g)=>n+g.idx.length/3,0))
{const o=[];for(const g of [...body,...rest])if(g.uv)for(let k=0;k<g.idx.length;k+=3){o.push(g.mat);for(let q=0;q<3;q++)o.push(g.uv[g.idx[k+q]*2],g.uv[g.idx[k+q]*2+1])}writeFileSync(process.env.BUILD+'/uv.bin',Buffer.from(Float32Array.from(o).buffer))}
for(const g of [...body,...rest]){const a=place[g.mat];if(!a){g.uv=null;continue}for(let k=0;k<g.uv.length;k+=2){g.uv[k]=a[0]+g.uv[k]*a[2];g.uv[k+1]=a[1]+g.uv[k+1]*a[3]}}
const ry=[.665,.773],fy=[.455,.549]
const rz=face(body,...ry,.26,1)+.012,fz=face(body,...fy,.2,-1)-.012
console.log('plates',rz,fz)
groups=[...body,...rest,plate(...ry,rz,.262,1),plate(...fy,fz,.2,-1)]
const h={hubs:[R,F],radius,frontR:radius,offset:R[0],tail:rz}
const glass={pos:body.filter(g=>g.tag===1).flatMap(g=>g.pos)}
for(const y of [1.0,1.1,1.25,1.35]){const near=q=>Math.abs(q-y)<.05;console.log('glass at',y,bounds(glass,(x,q,z)=>near(q)&&Math.abs(x)<.35&&z<.4).map(b=>b[2]),bounds(glass,(x,q,z)=>near(q)&&Math.abs(x)<.35&&z>1).map(b=>b[2]),bounds(glass,(x,q,z)=>near(q)&&Math.abs(z)<.4)[1][0])}
const full=build(OUT+'8.car',groups,h,{body:90000,wheel:9000,err:.001}),lite=build(OUT+'8-lite.car',groups,h,{body:13000,wheel:1500,err:.012})
if(process.env.PREVIEW)for(const [n,q] of [['full',full],['lite',lite]])preview(process.env.PREVIEW+'-'+n+'.ras',q,h,g=>({1:[.1,.3,.6],6:[.07,.07,.07],8:[1,0,0],11:[1,1,1],21:[.4,1,1],22:[1,.6,0],23:[.6,.6,.6]})[g.tag]||[1,0,1])
