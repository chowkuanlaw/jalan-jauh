// Shared steps for turning a Sketchfab .glb into the game's .car files.
// Set BUILD to a folder with ao, seen (compiled from ../racer/ao.c and seen.c).
import fs from 'fs'
import {execFileSync} from 'child_process'
import {MeshoptSimplifier as S} from 'meshoptimizer'
await S.ready
const B=process.env.BUILD||'.'
const f32=a=>Buffer.from(Float32Array.from(a).buffer)
export const bounds=(p,ok=()=>true)=>{const lo=[9,9,9],hi=[-9,-9,-9];for(let k=0;k<p.pos.length;k+=3)if(ok(p.pos[k],p.pos[k+1],p.pos[k+2]))for(let q=0;q<3;q++){lo[q]=Math.min(lo[q],p.pos[k+q]);hi[q]=Math.max(hi[q],p.pos[k+q])}return [lo,hi]}
// Keep the triangles of a part that pass a test on their centre.
export function pick(p,test,o){
  const map=new Map(),g={pos:[],nor:[],idx:[],uv:p.uv?[]:null,...o},s=o.shift||[0,0,0]
  for(let k=0;k<p.idx.length;k+=3){
    const v=[p.idx[k],p.idx[k+1],p.idx[k+2]],m=[0,1,2].map(q=>(p.pos[v[0]*3+q]+p.pos[v[1]*3+q]+p.pos[v[2]*3+q])/3)
    const uv=p.uv&&[0,1].map(q=>(p.uv[v[0]*2+q]+p.uv[v[1]*2+q]+p.uv[v[2]*2+q])/3)
    if(!test(...m,uv,k/3))continue
    for(const a of v){
      if(!map.has(a)){map.set(a,g.pos.length/3);for(let q=0;q<3;q++){g.pos.push(p.pos[a*3+q]-s[q]);g.nor.push(p.nor[a*3+q])}if(p.uv)g.uv.push(p.uv[a*2],p.uv[a*2+1])}
      g.idx.push(map.get(a))
    }
  }
  return g.idx.length?g:null
}
// Drop everything that no line of sight from outside can reach.
export function outside(name,groups){
  const tri=[];let n=0
  for(const g of groups){for(const a of g.idx)tri.push(g.pos[a*3],g.pos[a*3+1],g.pos[a*3+2]);n+=g.idx.length/3}
  fs.writeFileSync(B+'/s.in',Buffer.concat([Buffer.from(new Int32Array([n]).buffer),f32(tri)]))
  // KEEP reuses the last visibility result while adjusting later steps.
  const file=B+'/'+name+'.seen'
  if(!process.env.KEEP||!fs.existsSync(file)||fs.statSync(file).size!==n)execFileSync(B+'/seen',[B+'/s.in',file])
  const seen=fs.readFileSync(file);let at=0
  return groups.map(g=>{const from=at;at+=g.idx.length/3;const {pos,nor,idx,uv,...o}=g;return pick({pos,nor,idx,uv},(x,y,z,w,k)=>seen[from+k],o)}).filter(Boolean)
}
export function plate(y0,y1,z,hw,side){
  const pos=[],nor=[],idx=[],zb=z-side*.05,quad=(vs,nn)=>{const s=pos.length/3;for(const q of vs){pos.push(...q);nor.push(...nn)}idx.push(s,s+1,s+2,s,s+2,s+3)}
  quad([[-hw,y0,z],[hw,y0,z],[hw,y1,z],[-hw,y1,z]],[0,0,side]);quad([[-hw,y1,z],[hw,y1,z],[hw,y1,zb],[-hw,y1,zb]],[0,1,0]);quad([[-hw,y0,zb],[hw,y0,zb],[hw,y0,z],[-hw,y0,z]],[0,-1,0]);quad([[hw,y0,z],[hw,y0,zb],[hw,y1,zb],[hw,y1,z]],[1,0,0]);quad([[-hw,y0,zb],[-hw,y0,z],[-hw,y1,z],[-hw,y1,zb]],[-1,0,0])
  return {pos,nor,idx,uv:null,tag:11,kind:'body',keep:true}
}
// Furthest surface towards one end of the car behind a rectangle.
export function face(groups,y0,y1,hw,side){let m=0;for(const g of groups)if(g.kind==='body')for(let k=0;k<g.pos.length;k+=3)if(Math.abs(g.pos[k])<hw&&g.pos[k+1]>y0&&g.pos[k+1]<y1&&g.pos[k+2]*side>1.6)m=Math.max(m,g.pos[k+2]*side);return m*side}
export function build(file,groups,h,{body,wheel,err,extra,scale=12000}){
  const uvs=groups.some(g=>g.uv)
  const total=k=>groups.filter(g=>(g.kind==='wheel')===(k==='wheel')).reduce((n,g)=>n+g.idx.length/3,0)
  const rate={body:body/total('body'),wheel:wheel/total('wheel')}
  const out=groups.map(g=>{
    const {pos,nor,idx,uv}=g,ratio=Math.min(1,(g.kind==='wheel'?rate.wheel:rate.body)*(g.weight||1))
    if(g.keep||ratio>=1)return {...g,uv:uv||(uvs?new Array(pos.length/3*2).fill(0):null)}
    const map=new Map(),re=[],np=[],nn=[],nu=[]
    for(let k=0;k<pos.length/3;k++){
      const key=[0,1,2].map(q=>Math.round(pos[k*3+q]*24000)).join()+','+[0,1,2].map(q=>Math.round(nor[k*3+q]*24)).join()+(uv?','+Math.round(uv[k*2]*8000)+','+Math.round(uv[k*2+1]*8000):'')
      let v=map.get(key);if(v==null){v=np.length/3;map.set(key,v);for(let q=0;q<3;q++){np.push(pos[k*3+q]);nn.push(nor[k*3+q])}if(uv)nu.push(uv[k*2],uv[k*2+1])}
      re.push(v)
    }
    const I=Uint32Array.from(idx,k=>re[k]),target=Math.min(I.length,Math.max(12,Math.floor(I.length*ratio/3)*3)),w=uv?5:3
    const at=new Float32Array(np.length/3*w);for(let k=0;k<np.length/3;k++){for(let q=0;q<3;q++)at[k*w+q]=nn[k*3+q];if(uv){at[k*5+3]=nu[k*2];at[k*5+4]=nu[k*2+1]}}
    let [r]=S.simplifyWithAttributes(I,Float32Array.from(np),3,at,w,uv?[.3,.3,.3,1.5,1.5]:[.35,.35,.35],null,target,err,['ErrorAbsolute',...(err>.004?['Prune']:[])])
    if(err>.004&&r.length>target*1.5&&!uv)[r]=S.simplifySloppy(I,Float32Array.from(np),3,null,target,.03)
    const m2=new Map(),q={...g,pos:[],nor:[],idx:[],uv:uvs?[]:null}
    for(const a of r){if(!m2.has(a)){m2.set(a,q.pos.length/3);for(let k=0;k<3;k++){q.pos.push(np[a*3+k]);q.nor.push(nn[a*3+k])}if(uvs)q.uv.push(uv?nu[a*2]:0,uv?nu[a*2+1]:0)}q.idx.push(m2.get(a))}
    return q
  }).filter(g=>g.idx.length)
  const {hubs,radius,frontR,offset,tail}=h,[R,F]=hubs,tris=[],pts=[]
  for(const g of out)for(const w of g.kind==='wheel'?[0,1,2,3]:[0])for(const a of g.idx){
    if(g.kind==='wheel'){const s=w%2?1:-1,H=w<2?R:F;tris.push(s*(g.pos[a*3]+H[0]),g.pos[a*3+1]+H[1],g.pos[a*3+2]*s+H[2])}
    else tris.push(g.pos[a*3],g.pos[a*3+1],g.pos[a*3+2])
  }
  for(const g of out)for(let a=0;a<g.pos.length/3;a++){const o=g.kind==='wheel'?R:[0,0,0];for(let q=0;q<3;q++)pts.push(g.pos[a*3+q]+o[q]);for(let q=0;q<3;q++)pts.push(g.nor[a*3+q])}
  fs.writeFileSync(B+'/ao.in',Buffer.concat([Buffer.from(new Int32Array([tris.length/9,pts.length/6]).buffer),f32(tris),f32(pts)]))
  execFileSync(B+'/ao',[B+'/ao.in',B+'/ao.out']);const ao=fs.readFileSync(B+'/ao.out');let at=0
  for(const g of out){g.ao=ao.subarray(at,at+g.pos.length/3);if(g.part==='helm')g.ao=g.ao.map(v=>Math.max(v,170));at+=g.pos.length/3}
  const pack=list=>{
    let nv=0,ni=0;for(const g of list){nv+=g.pos.length/3;ni+=g.idx.length}
    const v=new Int16Array(nv*8),ix=new Uint32Array(ni),uv=new Uint16Array(nv*2);let a=0,k=0
    for(const g of list){
      for(let q=0;q<g.pos.length/3;q++){
        for(let r=0;r<3;r++){v[(a+q)*8+r]=Math.round(g.pos[q*3+r]*scale);v[(a+q)*8+3+r]=Math.round(Math.max(-1,Math.min(1,g.nor[q*3+r]))*32767)}
        v[(a+q)*8+6]=g.tag;v[(a+q)*8+7]=g.ao[q]
        if(uvs)for(let r=0;r<2;r++)uv[(a+q)*2+r]=Math.round(Math.max(0,Math.min(1,g.uv[q*2+r]))*65535)
      }
      for(const i of g.idx)ix[k++]=i+a
      a+=g.pos.length/3
    }
    console.log(file,'vertices',nv,'triangles',ni/3)
    return [Buffer.from(new Uint32Array([nv,ni]).buffer),Buffer.from(v.buffer),Buffer.from(ix.buffer),...(uvs?[Buffer.from(uv.buffer)]:[])]
  }
  // Calipers go last, in rim order, so the game can steer them with the wheels.
  const bodyList=[...out.filter(g=>g.kind==='body'&&!g.part),...out.filter(g=>g.kind==='caliper').sort((a,b)=>a.wheel-b.wheel)]
  const head=Buffer.alloc(28);head.writeUInt32LE(uvs?0x32525453:0x31525453,0);[offset,radius,frontR,R[2],F[2],tail].forEach((x,i)=>head.writeFloatLE(x,4+i*4))
  // Open-wheel cars add a turning steering wheel and a driver, with where the
  // wheel turns, the front track and how much narrower the front tyres are.
  const more=extra?[...pack(out.filter(g=>g.part==='helm')),...pack(out.filter(g=>g.part==='driver')),f32([...extra.pivot,extra.front,extra.slim])]:[]
  fs.writeFileSync(file,Buffer.concat([head,...pack(bodyList),...pack(out.filter(g=>g.kind==='wheel')),...more]))
  return out
}
export function preview(file,groups,h,colour){
  const o=[],[R,F]=h.hubs
  for(const g of groups)for(const w of g.kind==='wheel'?[0,1,2,3]:[0]){const c=colour(g),s=w%2?1:-1,H=w<2?R:F;for(let k=0;k<g.idx.length;k+=3){for(let q=0;q<3;q++){const a=g.idx[k+q];g.kind==='wheel'?o.push(s*(g.pos[a*3]+H[0]),g.pos[a*3+1]+H[1],g.pos[a*3+2]*s+H[2]):o.push(g.pos[a*3],g.pos[a*3+1],g.pos[a*3+2])}o.push(...c)}}
  fs.writeFileSync(file,Buffer.concat([Buffer.from(new Int32Array([o.length/12]).buffer),f32(o)]))
}
