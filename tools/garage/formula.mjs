// Seven open-wheel racing cars -> 9.car ... 15.car and their -lite.car files.
// BUILD=dir node formula.mjs name model.glb [model whose steering wheel to use]
// dir holds ao, seen and, from textures.py, t_<name>_<material>.raw
// Team names, sponsor marks and race numbers are not carried over: only the
// shapes are, sorted into painted panels, carbon, tyres and metal.
import fs from 'fs'
import {load} from './load.mjs'
import {pick,bounds,outside,build} from './pack.mjs'
const OUT=new URL('../../public/models/',import.meta.url).pathname,B=process.env.BUILD||'.'
const [,,name,file,donor]=process.argv
const cars={aston:9,ferrari:10,alpine:11,mclaren:12,cadillac:13,mercedes:14,redbull:15}
const model=cars[name],baked=model<13
// Loose pieces across all parts, welded by position.
function weld(parts){
  const at=new Map(),up=[],root=a=>{while(up[a]!==a)a=up[a]=up[up[a]];return a}
  for(const p of parts){
    p.w=new Uint32Array(p.pos.length/3)
    for(let i=0;i<p.w.length;i++){const k=[0,1,2].map(q=>Math.round(p.pos[i*3+q]*8000)).join();let v=at.get(k);if(v==null){v=up.length;up.push(v);at.set(k,v)}p.w[i]=v}
    for(let i=0;i<p.idx.length;i+=3){const a=root(p.w[p.idx[i]]);up[root(p.w[p.idx[i+1]])]=a;up[root(p.w[p.idx[i+2]])]=a}
  }
  const list=new Map()
  for(const p of parts){p.of=[];for(let i=0;i<p.idx.length;i+=3){
    const r=root(p.w[p.idx[i]]);let c=list.get(r)
    if(!c)list.set(r,c={id:list.size,n:0,lo:[9,9,9],hi:[-9,-9,-9]})
    c.n++;p.of.push(c)
    for(let j=0;j<3;j++)for(let q=0;q<3;q++){const v=p.pos[p.idx[i+j]*3+q];c.lo[q]=Math.min(c.lo[q],v);c.hi[q]=Math.max(c.hi[q],v)}
  }}
  return {list:[...list.values()],count:up.length}
}
function open(name,file){
  const {parts,json}=load(file)
  for(const p of parts)p.name=json.materials[p.mat].name
  return parts.filter(p=>!(json.materials[p.mat].alphaMode==='BLEND')&&!/decal|number|mirror_/.test(p.name)||/number_11/.test(p.name)||/mirror_/.test(p.name))
}
let parts=open(name,file)
// Real size, nose towards -z, wheels on y = 0, axles the same distance from the middle.
{
  const lo=[9,9,9],hi=[-9,-9,-9];for(const p of parts){const [a,b]=bounds(p);for(let q=0;q<3;q++){lo[q]=Math.min(lo[q],a[q]);hi[q]=Math.max(hi[q],b[q])}}
  const s=baked?1.96/(hi[0]-lo[0]):1
  for(const p of parts)for(let k=0;k<p.pos.length;k+=3){p.pos[k]*=-s;p.pos[k+1]*=s;p.pos[k+2]*=-s;p.nor[k]*=-1;p.nor[k+2]*=-1}
}
let {list}=weld(parts)
// The four tyres are the biggest round pieces at the corners.
const size=c=>[0,1,2].map(q=>c.hi[q]-c.lo[q]),mid=c=>[0,1,2].map(q=>(c.lo[q]+c.hi[q])/2)
const round=list.filter(c=>{const [x,y,z]=size(c),m=mid(c);return y>.6&&y<.8&&Math.abs(y-z)<.04&&x>.2&&x<.5&&Math.abs(m[0])>.6}).sort((a,b)=>b.n-a.n)
const corner=(sx,sz)=>round.filter(c=>Math.sign(mid(c)[0])===sx&&Math.sign(mid(c)[2])===sz).sort((a,b)=>size(b)[1]-size(a)[1])[0]
const tR=corner(1,1),tF=corner(1,-1),R=mid(tR),F=mid(tF),radius=size(tR)[1]/2,frontR=size(tF)[1]/2
// Some sources place the two sides a little unevenly.
const centre=[R[0],F[0]],even=[corner(-1,1),corner(-1,-1)].map((c,i)=>(Math.abs(mid(c)[0])+centre[i])/2)
const ZS=-(R[2]+F[2])/2,LIFT=radius-R[1]
console.log(name,{R,F,radius,frontR,widths:[size(tR)[0],size(tF)[0]],ZS,LIFT})
for(const p of parts)for(let k=0;k<p.pos.length;k+=3){p.pos[k+1]+=LIFT;p.pos[k+2]+=ZS}
for(const c of list){for(const e of [c.lo,c.hi]){e[1]+=LIFT;e[2]+=ZS}}
R[1]+=LIFT;F[1]+=LIFT;R[2]+=ZS;F[2]+=ZS
const width=[size(tR)[0],size(tF)[0]]
// A piece belongs to a wheel when all of it lies inside that tyre.
const inTyre=(c,t,H,r)=>{const m=mid(c),far=Math.max(...[c.lo[1],c.hi[1]].flatMap(y=>[c.lo[2],c.hi[2]].map(z=>Math.max(Math.abs(y-H[1]),Math.abs(z-H[2])))))
  return Math.sign(m[0])===Math.sign(H[0])&&far<r*1.03&&c.lo[0]>Math.abs(H[0])-width[t]/2-.06&&c.hi[0]<Math.abs(H[0])+width[t]/2+.06}
for(const c of list){
  const m=mid(c),t=m[2]>0?0:1,H=t?F:R,flip=m[0]<0?{lo:[-c.hi[0],...c.lo.slice(1)],hi:[-c.lo[0],...c.hi.slice(1)]}:c
  if(inTyre(flip,t,H,t?frontR:radius))c.wheel=(t?2:0)+(m[0]>0?1:0)
}
// ---- colour groups
const tex={},sample=(mat,u,v)=>{
  const t=tex[mat]??=(()=>{const f=B+'/t_'+name+'_'+mat+'.raw';if(!fs.existsSync(f))return {n:0};const b=fs.readFileSync(f);return {w:b.readUInt32LE(0),h:b.readUInt32LE(4),b,n:1}})()
  if(!t.n)return [128,128,128]
  const x=Math.min(t.w-1,Math.floor((u-Math.floor(u))*t.w)),y=Math.min(t.h-1,Math.floor((v-Math.floor(v))*t.h)),o=8+(y*t.w+x)*4
  return [t.b[o],t.b[o+1],t.b[o+2]]
}
const PAINT=0,GLASS=1,MATTE=3,ALLOY=4,TYRE=6,TAIL=8,CARBON=14,RIM=15,DISC=17,MIRROR=21
function named(p){
  const n=p.name
  if(/rear_light/.test(n))return TAIL
  if(/paint|number/.test(n))return PAINT
  if(/mirror_/.test(n))return MIRROR
  if(/carbon/.test(n))return CARBON
  if(/glass/.test(n))return GLASS
  if(/disc/.test(n))return DISC
  if(/hub/.test(n))return RIM
  if(/tread|sidewall/.test(n))return TYRE
  if(/chrome/.test(n))return ALLOY
  return MATTE
}
// Baked cars have one picture for everything. Decide panel by panel, then let
// each triangle follow its neighbours, so that lettering leaves no trace.
function split(p){
  const n=p.idx.length/3,tag=new Uint8Array(n),area=new Float32Array(n)
  for(let k=0;k<n;k++){
    const v=[0,1,2].map(j=>p.idx[k*3+j]),c=[0,0,0]
    for(const a of v){const s=sample(p.mat,p.uv[a*2],p.uv[a*2+1]);for(let q=0;q<3;q++)c[q]+=s[q]/3}
    const hi=Math.max(...c),lo=Math.min(...c)
    tag[k]=hi>78||hi-lo>34?1:0
    const e=(a,b)=>[0,1,2].map(q=>p.pos[a*3+q]-p.pos[b*3+q]),x=e(v[1],v[0]),y=e(v[2],v[0])
    area[k]=Math.hypot(x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0])/2
  }
  return {tag,area}
}
if(baked){
  // Votes gather on a 25 mm grid, blurred over a hand's width. Every triangle
  // is then cut where paint gives way to carbon, which leaves a clean edge.
  const S=.025,all=parts.map(split),votes=new Map(),key=(x,y,z)=>x+','+y+','+z
  parts.forEach((p,i)=>{for(let k=0;k<p.idx.length/3;k++){
    if(p.of[k].wheel!=null)continue
    const m=[0,1,2].map(q=>Math.round((p.pos[p.idx[k*3]*3+q]+p.pos[p.idx[k*3+1]*3+q]+p.pos[p.idx[k*3+2]*3+q])/3/S)),id=key(...m)
    let c=votes.get(id);if(!c)votes.set(id,c=[...m,0,0]);c[3+all[i].tag[k]]+=all[i].area[k]
  }})
  let field=new Map();for(const [k,c] of votes)field.set(k,[c[0],c[1],c[2],c[4]*1.15-c[3],c[3]+c[4]])
  for(let pass=0;pass<4;pass++)for(let axis=0;axis<3;axis++){
    const next=new Map()
    for(const c of field.values())for(const [o,w] of [[-1,.25],[0,.5],[1,.25]]){const m=[c[0],c[1],c[2]];m[axis]+=o;const id=key(...m);let t=next.get(id);if(!t)next.set(id,t=[...m,0,0]);t[3]+=c[3]*w;t[4]+=c[4]*w}
    field=next
  }
  const value=(x,y,z)=>{
    const g=[x/S,y/S,z/S],b=g.map(Math.floor),f=g.map((v,q)=>v-b[q]);let n=0,d=1e-12
    for(let k=0;k<8;k++){const o=[k&1,k>>1&1,k>>2],c=field.get(key(b[0]+o[0],b[1]+o[1],b[2]+o[2]));if(!c)continue;const w=o.reduce((w,v,q)=>w*(v?f[q]:1-f[q]),1);n+=c[3]*w;d+=c[4]*w}
    return n/d
  }
  for(const p of parts){
    const V=new Float32Array(p.pos.length/3);for(let i=0;i<V.length;i++)V[i]=value(p.pos[i*3],p.pos[i*3+1],p.pos[i*3+2])
    const pos=[...p.pos],nor=[...p.nor],idx=[],tags=[],of=[],cuts=new Map()
    const cut=(a,b)=>{const id=a<b?a+','+b:b+','+a;let v=cuts.get(id);if(v==null){const t=V[a]/(V[a]-V[b]);v=pos.length/3;for(let q=0;q<3;q++){pos.push(p.pos[a*3+q]+(p.pos[b*3+q]-p.pos[a*3+q])*t);nor.push(p.nor[a*3+q]+(p.nor[b*3+q]-p.nor[a*3+q])*t)}cuts.set(id,v)}return v}
    for(let k=0;k<p.of.length;k++){
      const t=[p.idx[k*3],p.idx[k*3+1],p.idx[k*3+2]],put=(a,b,c,s)=>{idx.push(a,b,c);tags.push(s>0?PAINT:CARBON);of.push(p.of[k])},up=t.map(v=>V[v]>0)
      const n=up.filter(Boolean).length
      if(n===0||n===3||p.of[k].wheel!=null){put(...t,V[t[0]]);continue}
      const lone=up.findIndex(v=>v===(n===1)),a=t[lone],b=t[(lone+1)%3],c=t[(lone+2)%3],ab=cut(a,b),ac=cut(a,c)
      put(a,ab,ac,V[a]);put(ab,b,c,V[b]);put(ab,c,ac,V[b])
    }
    p.pos=Float32Array.from(pos);p.nor=Float32Array.from(nor);p.idx=Uint32Array.from(idx);p.tags=tags;p.of=of
  }
}
const W=1,wheelTag=(p,c,k)=>{
  if(!baked)return named(p)
  if(c===tR)return TYRE
  const x=Math.max(...[0,1,2].map(j=>p.pos[p.idx[k*3+j]*3]))
  return size(c)[1]>.6?TYRE:x>R[0]+.02?RIM:DISC
}
// The tyre pieces of the baked cars include the wheel rim: tell them by radius.
const rimOf=(p,k)=>{let r=0;for(let j=0;j<3;j++){const a=p.idx[k*3+j]*3;r=Math.max(r,Math.hypot(p.pos[a+1]-R[1],p.pos[a+2]-R[2]))}return r<radius*.655}
let groups=[]
const helmBox=baked?null:{cadillac:[[-.15,.45,-.66],[.15,.75,-.48]],mercedes:[[-.15,.42,-.71],[.15,.70,-.53]],redbull:[[-.15,.45,-.80],[.15,.75,-.63]]}[name].map(v=>[v[0],v[1]+LIFT,v[2]+ZS])
const isHelm=c=>helmBox&&c.lo.every((v,q)=>v>=helmBox[0][q])&&c.hi.every((v,q)=>v<=helmBox[1][q])
if(!baked){const near=list.filter(isHelm);console.log('helm pieces',near.length,near.reduce((n,c)=>n+c.n,0))}
const belts=c=>baked&&false
for(const p of parts){
  const tags=new Map()
  for(let k=0;k<p.of.length;k++){
    const c=p.of[k];let t,kind='body'
    if(c.wheel!=null){if(c.wheel!==1){continue}kind='wheel';t=wheelTag(p,c,k);if(t===TYRE&&rimOf(p,k))t=RIM}
    else if(isHelm(c)){kind='helm';t=named(p)===CARBON?18:/sw_decals|lcd/.test(p.name)?MATTE:2}
    else t=baked?p.tags[k]:named(p)
    const id=kind+t;if(!tags.has(id))tags.set(id,{kind,tag:t,set:new Set()});tags.get(id).set.add(k)
  }
  for(const {kind,tag,set} of tags.values())groups.push(pick({...p,uv:null},(x,y,z,u,k)=>set.has(k),{tag,kind,shift:kind==='wheel'?R:undefined,weight:kind==='wheel'?tag===TYRE?.5:1.4:tag===PAINT?1.5:1}))
}
groups=groups.filter(Boolean).map(g=>({...g,shift:undefined}))
// A steering wheel from one of the other cars where the model has none.
let helm=groups.filter(g=>g.kind==='helm')
fs.mkdirSync(B+'/helm',{recursive:true})
if(helm.length)fs.writeFileSync(B+'/helm/'+name+'.json',JSON.stringify(helm.map(g=>({pos:[...g.pos],nor:[...g.nor],idx:[...g.idx],tag:g.tag}))))
else{
  const at={aston:[0,.63,-.60],ferrari:[0,.565,-.62],alpine:[0,.63,-.60],mclaren:[0,.63,-.60]}[name],src=JSON.parse(fs.readFileSync(B+'/helm/'+donor+'.json'))
  const b=[[9,9,9],[-9,-9,-9]];for(const g of src)for(let k=0;k<g.pos.length;k++){b[0][k%3]=Math.min(b[0][k%3],g.pos[k]);b[1][k%3]=Math.max(b[1][k%3],g.pos[k])}
  helm=src.map(g=>({...g,kind:'helm',uv:null,pos:g.pos.map((v,k)=>v-(b[0][k%3]+b[1][k%3])/2+at[k%3])}))
}
const body=outside('formula'+model,groups.filter(g=>g.kind==='body'))
console.log('body',groups.filter(g=>g.kind==='body').reduce((n,g)=>n+g.idx.length/3,0),'visible',body.reduce((n,g)=>n+g.idx.length/3,0))
const hb=[[9,9,9],[-9,-9,-9]];for(const g of helm)for(let k=0;k<g.pos.length;k++){hb[0][k%3]=Math.min(hb[0][k%3],g.pos[k]);hb[1][k%3]=Math.max(hb[1][k%3],g.pos[k])}
const pivot=[0,(hb[0][1]+hb[1][1])/2,(hb[0][2]+hb[1][2])/2]
console.log('helm box',hb,'pivot',pivot)
// The driver: helmet, visor and shoulders. Hidden in the cockpit view.
function driver(){
  const c=[0,pivot[1]+.175,pivot[2]+.52],shell={pos:[],nor:[],idx:[],uv:null,tag:11,kind:'driver'},visor={...shell,pos:[],nor:[],idx:[],tag:1},coat={...shell,pos:[],nor:[],idx:[],tag:MATTE}
  const ball=(g,o,rx,ry,rz,n,m,test=()=>true)=>{
    const at=(i,j)=>{const a=j/n*2*Math.PI,b=i/m*Math.PI,v=[Math.sin(b)*Math.sin(a),Math.cos(b),-Math.sin(b)*Math.cos(a)];return {p:[o[0]+v[0]*rx,o[1]+v[1]*ry,o[2]+v[2]*rz],n:v,a:(a+Math.PI)%(2*Math.PI)-Math.PI,y:v[1]}}
    for(let i=0;i<m;i++)for(let j=0;j<n;j++){const q=[at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1)];if(!test(q))continue;const s=g.pos.length/3;for(const v of q){g.pos.push(...v.p);g.nor.push(...v.n)}g.idx.push(s,s+1,s+2,s,s+2,s+3)}
  }
  const face=q=>q.every(v=>{const a=Math.min(v.a,2*Math.PI-v.a);return Math.abs(a)<1.32&&v.y>-.16&&v.y<.47})
  ball(shell,c,.128,.142,.152,24,14,q=>!face(q));ball(visor,c,.126,.14,.15,24,14,face)
  ball(coat,[0,c[1]-.235,c[2]+.04],.235,.13,.17,16,8)
  return [shell,visor,coat]
}
const extra=[...helm.map(g=>({...g,kind:'helm'})),...driver()]
const tail=Math.max(...body.flatMap(g=>{const o=[];for(let k=2;k<g.pos.length;k+=30)o.push(g.pos[k]);return o.reduce((a,b)=>Math.max(a,b),0)}))
let nose=0;for(const g of body)for(let k=2;k<g.pos.length;k+=3)nose=Math.min(nose,g.pos[k])
console.log('nose',nose,'tail',tail)
const h={hubs:[R,F],radius,frontR,offset:even[0],tail},wheels=groups.filter(g=>g.kind==='wheel')
// helm and driver travel as body pieces so they get the same contact shade.
const all=[...body,...wheels,...extra.map(g=>({...g,part:g.kind,kind:'body',keep:g.kind==='driver'}))]
export const spec={model,offsets:[R[0],F[0]],widths:width,pivot,nose,tail}
for(const [suffix,q] of [['',{body:95000,wheel:9000,err:.0016}],['-lite',{body:25000,wheel:1700,err:.006}]])build(OUT+model+suffix+'.car',all,h,{...q,scale:10900,extra:{pivot,front:even[1],slim:width[1]/width[0]}})
