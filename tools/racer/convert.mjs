// Converts Concept Car 039 (car.glb beside this file, from Sketchfab) to the game's .car format.
// npm i --no-save meshoptimizer, gcc -O3 -ffast-math ao.c -o ao -lm, then node convert.mjs in this folder.
import fs from 'fs';import {execFileSync} from 'child_process';import {MeshoptSimplifier as S} from 'meshoptimizer'
await S.ready
const b=fs.readFileSync('car.glb'),n=b.readUInt32LE(12),j=JSON.parse(b.subarray(20,20+n)),bin=b.subarray(28+n)
const acc=i=>{const a=j.accessors[i],v=j.bufferViews[a.bufferView],k={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type],A={5126:Float32Array,5125:Uint32Array,5123:Uint16Array}[a.componentType],st=v.byteStride||k*A.BYTES_PER_ELEMENT,o=new A(a.count*k),off=(v.byteOffset||0)+(a.byteOffset||0);const f={5126:'readFloatLE',5125:'readUInt32LE',5123:'readUInt16LE'}[a.componentType];for(let i=0;i<a.count;i++)for(let q=0;q<k;q++)o[i*k+q]=bin[f](off+i*st+q*A.BYTES_PER_ELEMENT);return o}
const mul=(A,B)=>{const o=Array(16).fill(0);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=A[k*4+r]*B[c*4+k];return o}
const I=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],parts=[]
const YS=.092,ZC=2.03
;(function walk(i,M){const nd=j.nodes[i];if(nd.matrix)M=mul(M,nd.matrix)
 if(nd.mesh!=null)for(const p of j.meshes[nd.mesh].primitives){const P=acc(p.attributes.POSITION),N=acc(p.attributes.NORMAL),idx=Uint32Array.from(acc(p.indices))
  const pos=new Float32Array(P.length),nor=new Float32Array(P.length)
  for(let k=0;k<P.length;k+=3){const T=(v,w)=>[0,1,2].map(r=>M[r]*v[k]+M[4+r]*v[k+1]+M[8+r]*v[k+2]+w*M[12+r]);const a=T(P,1),q=T(N,0),l=Math.hypot(...q)||1;pos.set([-a[0],a[1]-YS,-a[2]-ZC],k);nor.set([-q[0]/l,q[1]/l,-q[2]/l],k)}
  parts.push({id:+nd.name.replace('Object_',''),mat:j.materials[p.material].name,pos,nor,idx})}
 for(const c of nd.children||[])walk(c,M)})(j.scenes[0].nodes[0],I)
const tag={'blockers':3,'body_color_supra.001':0,'brakeCalipers':16,'chrome':5,'chrome_turnlight':10,'headlightCovers':1,'metal_1.001':17,'plasticBlur':3,'plasticShiny':2,'rims.001':15,'rubber___tires.001':6,'tireProtector':6,'Material.001':8}
const wheelIds=new Set([2,3,6,23,24]),half=new Set()
// hub centres
const tyre=parts.find(p=>p.id===2);const box=(p,f)=>{let lo=[9,9,9],hi=[-9,-9,-9];for(let k=0;k<p.pos.length;k+=3)if(f(p.pos[k],p.pos[k+1],p.pos[k+2]))for(let q=0;q<3;q++){lo[q]=Math.min(lo[q],p.pos[k+q]);hi[q]=Math.max(hi[q],p.pos[k+q])}return [lo,hi]}
const FB=box(tyre,(x,y,z)=>x>0&&z<0),RB=box(tyre,(x,y,z)=>x>0&&z>0);console.log('front',FB,'rear',RB)
const c=B=>[0,1,2].map(q=>(B[0][q]+B[1][q])/2),F=c(FB),R=c(RB),radius=.433,frontR=.433
const offset=(F[0]+R[0])/2;console.log({F,R,radius,frontR,offset})
// Split into groups of triangles with a tag
const groups=[] // {pos,nor,idx,tag,kind}
const pick=(p,test,shift,t,kind,wheel)=>{const map=new Map(),pos=[],nor=[],idx=[];for(let k=0;k<p.idx.length;k+=3){const v=[p.idx[k],p.idx[k+1],p.idx[k+2]],m=[0,1,2].map(q=>(p.pos[v[0]*3+q]+p.pos[v[1]*3+q]+p.pos[v[2]*3+q])/3);if(!test(...m))continue;for(const a of v){if(!map.has(a)){map.set(a,pos.length/3);for(let q=0;q<3;q++){pos.push(p.pos[a*3+q]-shift[q]);nor.push(p.nor[a*3+q])}}idx.push(map.get(a))}}
 if(idx.length)groups.push({pos,nor,idx,tag:t,kind,wheel})}
for(const p of parts){const t=tag[p.mat]
 if(wheelIds.has(p.id))pick(p,(x,y,z)=>x>0&&z>0,[R[0],R[1],R[2]],t,'wheel')
 else if(p.id===4)for(let w=0;w<4;w++)pick(p,(x,y,z)=>(z>0?0:2)+(x>0?1:0)===w,[0,0,0],16,'caliper',w)
 else if(p.id===8){pick(p,(x,y,z)=>y>.79,[0,0,0],9,'body');pick(p,(x,y,z)=>y<=.79,[0,0,0],8,'body')}
 else pick(p,()=>true,[0,0,0],t,'body')}
// A number plate on the flat black panel at the tail
const rearPanel=box({pos:Float32Array.from(groups.filter(g=>g.tag===3&&g.kind==='body').flatMap(g=>g.pos))},(x,y,z)=>Math.abs(x)<.26&&y>.4&&y<.54&&z>2);console.log('panel z',rearPanel)
const pz=rearPanel[1][2]+.012,y0=.4,y1=.508,hw=.262
{const pos=[],nor=[],idx=[];const quad=(vs,nn)=>{const s=pos.length/3;for(const q of vs){pos.push(...q);nor.push(...nn)}idx.push(s,s+1,s+2,s,s+2,s+3)};const zb=pz-.05
 quad([[-hw,y0,pz],[hw,y0,pz],[hw,y1,pz],[-hw,y1,pz]],[0,0,1]);quad([[-hw,y1,pz],[hw,y1,pz],[hw,y1,zb],[-hw,y1,zb]],[0,1,0]);quad([[-hw,y0,zb],[hw,y0,zb],[hw,y0,pz],[-hw,y0,pz]],[0,-1,0]);quad([[hw,y0,pz],[hw,y0,zb],[hw,y1,zb],[hw,y1,pz]],[1,0,0]);quad([[-hw,y0,zb],[-hw,y0,pz],[-hw,y1,pz],[-hw,y1,zb]],[-1,0,0])
 groups.push({pos,nor,idx,tag:11,kind:'body',keep:true})}
function build(name,bodyRatio,wheelRatio,err){
 const out=groups.map(g=>{let {pos,nor,idx}=g;const ratio=g.kind==='wheel'?wheelRatio:bodyRatio;if(g.keep||ratio>=1)return g
  // weld exact duplicates first so the simplifier can collapse across them
  const map=new Map(),re=[],np=[],nn=[];for(let k=0;k<pos.length/3;k++){const key=[0,1,2].map(q=>Math.round(pos[k*3+q]*24000)).join()+','+[0,1,2].map(q=>Math.round(nor[k*3+q]*24)).join();let v=map.get(key);if(v==null){v=np.length/3;map.set(key,v);np.push(pos[k*3],pos[k*3+1],pos[k*3+2]);nn.push(nor[k*3],nor[k*3+1],nor[k*3+2])}re.push(v)}
  let I2=Uint32Array.from(idx,k=>re[k]);const target=Math.max(36,Math.floor(I2.length*ratio/3)*3)
  const [r,e]=S.simplifyWithAttributes(I2,Float32Array.from(np),3,Float32Array.from(nn),3,[.35,.35,.35],null,target,err,['ErrorAbsolute'])
  let res=r
  if(err>.004&&r.length>target*1.4)res=S.simplifySloppy?r:r
  const m2=new Map(),p2=[],n2=[],i2=[];for(const a of res){if(!m2.has(a)){m2.set(a,p2.length/3);p2.push(np[a*3],np[a*3+1],np[a*3+2]);n2.push(nn[a*3],nn[a*3+1],nn[a*3+2])}i2.push(m2.get(a))}
  return {...g,pos:p2,nor:n2,idx:i2}})
 // occlusion over the assembled car
 const tris=[],pts=[];const world=(g,f)=>{for(const w of g.kind==='wheel'?[0,1,2,3]:[0]){const T=g.kind==='wheel'?(a)=>{const s=w%2?1:-1,z=w<2?R[2]:F[2],y=w<2?R[1]:F[1];return [s*(g.pos[a*3]+(w<2?R[0]:F[0])),g.pos[a*3+1]+y,g.pos[a*3+2]*s+z]}:a=>[g.pos[a*3],g.pos[a*3+1],g.pos[a*3+2]];f(T)}}
 for(const g of out)world(g,T=>{for(const a of g.idx)tris.push(...T(a))})
 for(const g of out)for(let a=0;a<g.pos.length/3;a++){const o=g.kind==='wheel'?[R[0],R[1],R[2]]:[0,0,0];pts.push(g.pos[a*3]+o[0],g.pos[a*3+1]+o[1],g.pos[a*3+2]+o[2],g.nor[a*3],g.nor[a*3+1],g.nor[a*3+2])}
 const h=Buffer.from(new Int32Array([tris.length/9,pts.length/6]).buffer);fs.writeFileSync('ao.in',Buffer.concat([h,Buffer.from(Float32Array.from(tris).buffer),Buffer.from(Float32Array.from(pts).buffer)]))
 execFileSync('./ao',['ao.in','ao.out']);const ao=fs.readFileSync('ao.out');let at=0;for(const g of out){g.ao=ao.subarray(at,at+g.pos.length/3);at+=g.pos.length/3}
 const pack=list=>{let nv=0,ni=0;for(const g of list){nv+=g.pos.length/3;ni+=g.idx.length}const v=new Int16Array(nv*8),ix=new Uint32Array(ni);let a=0,k=0;for(const g of list){for(let q=0;q<g.pos.length/3;q++){for(let r=0;r<3;r++){v[(a+q)*8+r]=Math.round(g.pos[q*3+r]*12000);v[(a+q)*8+3+r]=Math.round(Math.max(-1,Math.min(1,g.nor[q*3+r]))*32767)}v[(a+q)*8+6]=g.tag;v[(a+q)*8+7]=g.ao[q]}for(const i of g.idx)ix[k++]=i+a;a+=g.pos.length/3}
  console.log(name,nv,ni/3);return [Buffer.from(new Uint32Array([nv,ni]).buffer),Buffer.from(v.buffer),Buffer.from(ix.buffer)]}
 const body=[...out.filter(g=>g.kind==='body'),...out.filter(g=>g.kind==='caliper').sort((a,b)=>a.wheel-b.wheel)],wheel=out.filter(g=>g.kind==='wheel')
 const head=Buffer.alloc(28);head.writeUInt32LE(0x31525453,0);[offset,radius,frontR,R[2],F[2],pz].forEach((x,i)=>head.writeFloatLE(x,4+i*4))
 fs.writeFileSync('../../public/models/'+name+'.car',Buffer.concat([head,...pack(body),...pack(wheel)]))}
build('6',.55,1,.0006);build('6-lite',.05,.1,.02)
let lipMin=9;for(const g of groups)if(g.kind==='wheel'){let lo=9,hi=0,x0=9,x1=-9;for(let k=0;k<g.pos.length;k+=3){const r=Math.hypot(g.pos[k+1],g.pos[k+2]);lo=Math.min(lo,r);hi=Math.max(hi,r);x0=Math.min(x0,g.pos[k]);x1=Math.max(x1,g.pos[k])}console.log('tag',g.tag,'r',lo.toFixed(3),hi.toFixed(3),'x',x0.toFixed(3),x1.toFixed(3))}
for(const g of groups)if(g.kind==='caliper'){const hub=g.wheel<2?R:F;let m=0,mx=0;for(let k=0;k<g.pos.length;k+=3){m=Math.max(m,(g.pos[k+1]-hub[1])**2+(g.pos[k+2]-hub[2])**2);mx=Math.max(mx,Math.abs(Math.abs(g.pos[k])-offset))}console.log('cal',g.wheel,m,mx)}
console.log('plate z',pz)
