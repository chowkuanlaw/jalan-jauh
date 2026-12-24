// The real cabins of the crossover and the rally hatchback -> cabin-7.bin, cabin-8.bin
// BUILD=dir node cabin.mjs x50|satria model.glb        (dir holds ao and seen-from)
// Both come out with the wheel on the right, as sold in Malaysia.
import {writeFileSync,readFileSync} from 'fs'
import {execFileSync} from 'child_process'
import {gzipSync} from 'zlib'
import {MeshoptSimplifier as S} from 'meshoptimizer'
import {load} from './load.mjs'
import {pick,bounds} from './pack.mjs'
await S.ready
const [,,which,file]=process.argv,B=process.env.BUILD||'.',OUT=new URL('../../public/models/',import.meta.url).pathname
const f32=a=>Buffer.from(Float32Array.from(a).buffer)
export const KIND={solid:0,metal:1,cluster:2,centre:3,mirror:4,skin:5,glow:6,paint:7,soft:8}
// Loose pieces of a part, welded by position.
function pieces(p){
  const n=p.pos.length/3,up=Int32Array.from({length:n},(_,i)=>i),root=a=>{while(up[a]!==a)a=up[a]=up[up[a]];return a},at=new Map()
  for(let i=0;i<n;i++){const k=[0,1,2].map(q=>Math.round(p.pos[i*3+q]*5000)).join();at.has(k)?up[root(i)]=root(at.get(k)):at.set(k,i)}
  for(let k=0;k<p.idx.length;k+=3){up[root(p.idx[k])]=root(p.idx[k+1]);up[root(p.idx[k+1])]=root(p.idx[k+2])}
  const m=new Map(),of=new Int32Array(p.idx.length/3)
  for(let k=0;k<p.idx.length;k+=3){const r=root(p.idx[k]);let c=m.get(r);if(!c)m.set(r,c={id:m.size,n:0,lo:[9,9,9],hi:[-9,-9,-9]});c.n++;of[k/3]=c.id;for(let j=0;j<3;j++)for(let q=0;q<3;q++){const v=p.pos[p.idx[k+j]*3+q];c.lo[q]=Math.min(c.lo[q],v);c.hi[q]=Math.max(c.hi[q],v)}}
  return {list:[...m.values()],of}
}
const inside=(c,lo,hi)=>c.lo.every((v,q)=>v>=lo[q])&&c.hi.every((v,q)=>v<=hi[q])
const flipX=(g,about)=>{for(let k=0;k<g.pos.length;k+=3){g.pos[k]=2*about-g.pos[k];g.nor[k]*=-1}}
const srgb=v=>v<=.0031308?v*12.92:1.055*v**(1/2.4)-.055
// Lay a rectangle's own picture over it: left to right, bottom to top.
const frame=g=>{const [lo,hi]=bounds(g);g.uv=[];for(let k=0;k<g.pos.length;k+=3)g.uv.push((g.pos[k]-lo[0])/(hi[0]-lo[0]),(g.pos[k+1]-lo[1])/(hi[1]-lo[1]));return g}

let groups=[],glass=[],wheel={},eyes,eye,roof,target
if(which==='x50'){
  const LIFT=.0119,ZS=.12,{parts,json}=load(file)
  // Mirrored from left-hand drive, x as in the source file.
  for(const p of parts){p.id=+p.name.replace('Object_','');for(let k=0;k<p.pos.length;k+=3){p.pos[k+1]+=LIFT;p.pos[k+2]=ZS-p.pos[k+2];p.nor[k+2]*=-1}}
  eye=[.355,1.235,.17];roof=[1.47,.6,-.42,1.3]
  const skip=/Tire|hub|Suspension|Trunk|Hydraulic|HeadLamp|qianlian|houweiqi|Tail_Light|Rear_Logo|SunRoof|wiper/
  const W={lo:[.165,.875,-.52],hi:[.546,1.192,-.32]}
  for(const p of parts){
    if(skip.test(p.path))continue
    const m=json.materials[p.mat],pbr=m.pbrMetallicRoughness||{},col=(pbr.baseColorFactor||[1,1,1]).slice(0,3).map(srgb),name=m.name
    if(p.id===61){glass.push(pick(p,(x,y,z)=>z<-.3&&y<1.53&&y>1.02,{}));continue}
    if(/Glass/.test(name))continue
    if(p.id===5||p.id===6){groups.push({...frame(pick(p,()=>true,{})),kind:p.id===5?KIND.centre:KIND.cluster,rgb:[1,1,1],gloss:.9,keep:true});continue}
    let kind=KIND.solid,gloss=.35,rgb=col
    if(/CarPaint/.test(name)){kind=KIND.paint;gloss=.95}
    else if(/Stainless|Chrome|Nei_Metal/.test(name)){kind=KIND.metal;gloss=/Matte/.test(name)?.5:.72;rgb=col.map(v=>v*.92)}
    else if(/Leather|Felt|cloth|Seatbelt/i.test(name)){kind=KIND.soft;gloss=/Leather/i.test(name)?.42:.08;if(/Felt/.test(name))rgb=[.2,.2,.21]}
    else if(/Rearview/.test(name)){rgb=[.75,.75,.75];gloss=.8}
    else if(/Light_Red$|Yellow_light|Symbol_blue|Symbol_Green/.test(name)){kind=KIND.glow;gloss=.4}
    else if(/Pitch_black/.test(name))gloss=.74
    else if(/Default/.test(name))rgb=[.2,.2,.2]
    // Pure black trim would lose all its shape in the shade.
    rgb=rgb.map(v=>Math.max(v,.105))
    const all=pieces(p)
    // The three mirror glasses are plain bright pieces in the source.
    const looks=new Set(all.list.filter(c=>p.id===141?inside(c,[-.13,1.33,-.43],[.13,1.42,-.4]):(p.id===70||p.id===89)&&inside(c,[Math.min(...c.lo),1.07,-.67],[Math.max(...c.hi,1.02),1.225,-.58])&&Math.min(Math.abs(c.lo[0]),Math.abs(c.hi[0]))>.8).map(c=>c.id))
    if(looks.size){console.log('mirror',p.id,looks.size);groups.push({...frame(pick(p,(x,y,z,u,k)=>looks.has(all.of[k]),{})),kind:KIND.mirror,rgb:[1,1,1],gloss:1,keep:true})}
    const {list,of}=all,dash=/ip_1|IP_/.test(p.path)
    const turns=new Set(dash?list.filter(c=>inside(c,W.lo,W.hi)&&c.hi[2]>-.465).map(c=>c.id):[])
    // The maker's badge on the wheel boss.
    const badge=new Set(p.id===9?list.filter(c=>inside(c,[.31,1.0,-.395],[.4,1.04,-.36])).map(c=>c.id):[])
    if(p.id===9)console.log('badge pieces',badge.size)
    const o={kind,rgb,gloss,name}
    const hub=pick(p,(x,y,z,u,k)=>turns.has(of[k])&&!badge.has(of[k]),{...o,turns:true})
    if(hub)groups.push(hub)
    let rest=pick(p,(x,y,z,u,k)=>!turns.has(of[k])&&!looks.has(of[k]),o)
    if(rest&&/Symbol/.test(name)){
      // Turn printed words and icons back so that they read properly.
      const q=pieces(rest),near=(a,b)=>a.hi.every((v,i)=>v+.0045>b.lo[i])&&b.hi.every((v,i)=>v+.0045>a.lo[i]),grp=q.list.map((_,i)=>i),r=i=>{while(grp[i]!==i)i=grp[i];return i}
      q.list.forEach((a,i)=>q.list.forEach((b,j)=>{if(j>i&&near(a,b))grp[r(i)]=r(j)}))
      const box={};q.list.forEach((c,i)=>{const b=box[r(i)]??={lo:9,hi:-9};b.lo=Math.min(b.lo,c.lo[0]);b.hi=Math.max(b.hi,c.hi[0])})
      const done=new Set();for(let k=0;k<rest.idx.length;k++){const v=rest.idx[k];if(done.has(v))continue;done.add(v);const b=box[r(q.of[k/3|0])];rest.pos[v*3]=b.lo+b.hi-rest.pos[v*3];rest.nor[v*3]*=-1}
    }
    if(rest)groups.push(rest)
  }
  const h=groups.filter(g=>g.turns),rim=h.filter(g=>/mesh/.test(g.name)).flatMap(g=>g.pos)
  // A plain cap where the badge was.
  {const z=-.3845,g={pos:[],nor:[],idx:[0,1,2,0,2,3],uv:null,kind:KIND.solid,rgb:[.13,.13,.135],gloss:.5,name:'cap',turns:true};for(const [x,y] of [[.313,1.005],[.397,1.005],[.397,1.035],[.313,1.035]]){g.pos.push(x,y,z);g.nor.push(0,.3,.95)}h.push(g);groups.push(g)}
  wheel.of=h;wheel.rim=rim;target=+process.env.TRIS||105000
  // Inside mirror: the glass faces the seats.
}else{
  const LIFT=.5345,ZS=.0885,{parts}=load(file)
  for(const p of parts)if(p.flip)for(let k=0;k<p.pos.length;k+=3){p.pos[k]*=-1;p.nor[k]*=-1}
  const c=[1,-1].map(end=>{const t=parts.filter(p=>p.mat===7).map(p=>bounds(p)).filter(b=>(b[0][2]+b[1][2])*end>0).map(b=>[0,1,2].map(q=>(b[0][q]+b[1][q])/2));return [(t[0][0]+t[1][0])/2,(t[0][2]+t[1][2])/2]})
  const slope=(c[0][0]-c[1][0])/(c[0][1]-c[1][1]),x0=c[0][0]-slope*c[0][1],a=Math.atan(slope),co=Math.cos(a),si=Math.sin(a)
  // Squared up like the outside, then mirrored so that the wheel is on the right.
  for(const p of parts){
    for(let k=0;k<p.pos.length;k+=3){const x=p.pos[k]-x0,z=p.pos[k+2],u=p.nor[k],w=p.nor[k+2];p.pos[k]=co*x-si*z;p.pos[k+2]=ZS-(si*x+co*z);p.pos[k+1]+=LIFT;p.nor[k]=co*u-si*w;p.nor[k+2]=-(si*u+co*w)}
    for(let k=0;k<p.uv.length;k++)p.uv[k]-=Math.floor(p.uv[k]-1e-6)
  }
  eye=[.4,1.21,.46];roof=[1.45,.56,-.16,1.2]
  const place={0:[0,0,.75,1],1:[.75,0,.25,1/3],2:[.75,1/3,.25,1/3]}
  const uvs=[]
  for(const p of parts){
    if(!place[p.mat]||/bump|boot|wheel/.test(p.name.split('_ok')[0]))continue
    const {list,of}=pieces(p),shell=/chassis_chassis_1/.test(p.name)
    if(p.mat===1){glass.push(/windscreen/.test(p.name)?pick(p,()=>true,{}):null);if(/windscreen|door/.test(p.name))continue
      // Side and rear panes are clear from inside. Keep only the black trim.
      continue}
    const turns=new Set(shell?list.filter(c=>inside(c,[.2,.75,-.06],[.6,1.13,.09])).map(c=>c.id):[])
    // The game's own moving wipers take the place of the fixed ones.
    const wipers=new Set(shell?list.filter(c=>inside(c,[-.7,.93,-1.05],[.7,1.3,-.4])&&c.hi[1]>1).map(c=>c.id):[])
    if(shell)console.log('wheel pieces',turns.size,'wipers',list.filter(c=>wipers.has(c.id)).map(c=>c.n+':'+c.lo.map(v=>v.toFixed(2))+'|'+c.hi.map(v=>v.toFixed(2))).join('  '))
    const screen=(u)=>p.mat===0&&u[0]>4/1400&&u[0]<53/1400&&u[1]>360/1400&&u[1]<394/1400
    const o={kind:KIND.skin,rgb:[1,1,1],gloss:.3}
    const looking=u=>p.mat===0&&u[1]>590/1400&&u[1]<645/1400&&(u[0]>742/1400&&u[0]<792/1400||u[0]>283/1400&&u[0]<337/1400)
    const mirror=/door/.test(p.name)&&pick(p,(x,y,z,u)=>looking(u)&&Math.abs(x)>.79&&z>.08&&z<.23,{kind:KIND.mirror,rgb:[1,1,1],gloss:1,keep:true})
    if(mirror){console.log('mirror',bounds(mirror),mirror.idx.length/3);groups.push(frame(mirror))}
    const lcd=shell&&pick(p,(x,y,z,u)=>screen(u),{kind:KIND.cluster,rgb:[1,1,1],gloss:.8,keep:true})
    if(lcd){console.log('display',bounds(lcd),lcd.idx.length/3);groups.push(frame(lcd))}
    for(const g of [pick(p,(x,y,z,u,k)=>turns.has(of[k])&&!screen(u),{...o,turns:true}),pick(p,(x,y,z,u,k)=>!turns.has(of[k])&&!wipers.has(of[k])&&!screen(u)&&!(mirror&&looking(u)&&Math.abs(x)>.79&&z>.08&&z<.23),o)])if(g){
      const s=place[p.mat];g.raw=p.mat;g.src=g.uv.slice();for(let k=0;k<g.uv.length;k+=2){g.uv[k]=s[0]+g.uv[k]*s[2];g.uv[k+1]=s[1]+g.uv[k+1]*s[3]}
      groups.push(g)
    }
  }
  wheel.of=groups.filter(g=>g.turns);wheel.rim=wheel.of[0].pos;target=1e9
}
glass=glass.filter(Boolean)
// Steering axis: centre and rake of the rim.
{
  const b=bounds({pos:wheel.of.flatMap(g=>g.pos)}),r=wheel.rim,n=r.length/3
  let y=0,z=0;for(let k=0;k<r.length;k+=3){y+=r[k+1];z+=r[k+2]}y/=n;z/=n
  let yy=0,yz=0;for(let k=0;k<r.length;k+=3){yy+=(r[k+1]-y)**2;yz+=(r[k+1]-y)*(r[k+2]-z)}
  const tilt=Math.atan2(yz,yy)
  wheel.radius=(b[1][0]-b[0][0])/2;wheel.x=(b[0][0]+b[1][0])/2;wheel.phi=tilt
  wheel.y=(b[0][1]+b[1][1])/2;wheel.z=z+(wheel.y-y)*Math.tan(tilt)
  console.log('wheel',b,wheel.x,wheel.y,wheel.z,'rake',tilt*57.3,'radius',wheel.radius)
  if(which==='x50')for(const g of wheel.of)flipX(g,wheel.x)
}
// Windscreen as a smooth sheet over the same two parameters as the game's own
// glass: u across (-1..1), t up (0..1). The wipers sweep on it.
const pane={};{
  const v=glass.flatMap(g=>g.pos),y0=Math.min(...v.filter((_,k)=>k%3===1&&Math.abs(v[k-1])<.12)),y1=Math.max(...v.filter((_,k)=>k%3===1&&Math.abs(v[k-1])<.12))
  const wide=(a,b)=>{let m=0;for(let k=0;k<v.length;k+=3)if(v[k+1]>a&&v[k+1]<b)m=Math.max(m,Math.abs(v[k]));return m}
  const H=y1-y0,w0=wide(y0-.02,y0+H*.2),w1=wide(y1-H*.2,y1+.02)
  // z as a quadratic in x and height, by least squares.
  const A=Array.from({length:5},()=>Array(6).fill(0))
  for(let k=0;k<v.length;k+=3){const t=(v[k+1]-y0)/H,x=v[k],f=[1,t,t*t,x*x,x*x*t];for(let i=0;i<5;i++){for(let j=0;j<5;j++)A[i][j]+=f[i]*f[j];A[i][5]+=f[i]*v[k+2]}}
  for(let i=0;i<5;i++){let p=i;for(let j=i;j<5;j++)if(Math.abs(A[j][i])>Math.abs(A[p][i]))p=j;[A[i],A[p]]=[A[p],A[i]];for(let j=0;j<5;j++)if(j!==i){const q=A[j][i]/A[i][i];for(let k=i;k<6;k++)A[j][k]-=q*A[i][k]}}
  const z=A.map((r,i)=>r[5]/r[i]);let e=0;for(let k=0;k<v.length;k+=3){const t=(v[k+1]-y0)/H,x=v[k];e=Math.max(e,Math.abs(z[0]+z[1]*t+z[2]*t*t+z[3]*x*x+z[4]*x*x*t-v[k+2]))}
  Object.assign(pane,{y0,H,w0,w1,z});console.log('glass',pane,'worst fit',e)
}
// What the seats can see.
{
  const pts=[eye,[eye[0]-.05,eye[1]+.03,eye[2]-.04],[eye[0]+.05,eye[1]-.03,eye[2]+.03],[eye[0]-.01,eye[1],eye[2]+.05],[-eye[0]+.053,eye[1]-.006,eye[2]+.087],[eye[0]-.006,eye[1]-.03,eye[2]],[eye[0]-.07,eye[1]-.093,eye[2]+.104],[eye[0],eye[1]+.05,eye[2]+.06]]
  const tri=[];let n=0;for(const g of groups){if(g.turns)continue;for(const a of g.idx)tri.push(g.pos[a*3],g.pos[a*3+1],g.pos[a*3+2]);n+=g.idx.length/3}
  writeFileSync(B+'/s.in',Buffer.concat([Buffer.from(new Int32Array([n]).buffer),f32(tri)]));writeFileSync(B+'/eyes.in',f32(pts.flat()))
  execFileSync(B+'/seen-from',[B+'/s.in',B+'/cabin.seen',B+'/eyes.in']);const seen=readFileSync(B+'/cabin.seen');let at=0
  // The wheel turns: all of it stays, and it hides nothing behind it.
  groups=groups.map(g=>{if(g.turns)return g;const from=at;at+=g.idx.length/3;if(g.keep)return g;const {pos,nor,idx,uv,src,...o}=g;return pick({pos,nor,idx,uv},(x,y,z,w,k)=>seen[from+k],o)}).filter(Boolean)
  console.log('triangles',n,'visible',groups.reduce((n,g)=>n+g.idx.length/3,0))
}
if(which!=='x50'){const o=[];for(const g of groups)if(g.raw!=null)for(let k=0;k<g.idx.length;k+=3){o.push(g.raw);const s=g.raw===0?[0,0,.75,1]:[.75,g.raw===1?0:1/3,.25,1/3];for(let q=0;q<3;q++)o.push((g.uv[g.idx[k+q]*2]-s[0])/s[2],(g.uv[g.idx[k+q]*2+1]-s[1])/s[3])}writeFileSync(B+'/uv-cabin.bin',Buffer.from(Float32Array.from(o).buffer))}
const total=groups.reduce((n,g)=>n+g.idx.length/3,0)
groups=groups.map(g=>{
  const near=g.turns?2.2:g.kind===KIND.paint?.35:1,ratio=Math.min(1,target/total*near)
  if(g.keep||ratio>=1)return g
  const map=new Map(),P=[],N=[],U=[],re=[]
  for(let k=0;k<g.pos.length/3;k++){const key=[0,1,2].map(q=>Math.round(g.pos[k*3+q]*24000)).join()+','+[0,1,2].map(q=>Math.round(g.nor[k*3+q]*24)).join();let v=map.get(key);if(v==null){v=P.length/3;map.set(key,v);for(let q=0;q<3;q++){P.push(g.pos[k*3+q]);N.push(g.nor[k*3+q])}if(g.uv)U.push(g.uv[k*2],g.uv[k*2+1])}re.push(v)}
  const I=Uint32Array.from(g.idx,k=>re[k]),goal=Math.min(I.length,Math.max(12,Math.floor(I.length*ratio/3)*3))
  const [r]=S.simplifyWithAttributes(I,Float32Array.from(P),3,Float32Array.from(N),3,[.25,.25,.25],null,goal,.0016,['ErrorAbsolute','Prune'])
  const m=new Map(),q={...g,pos:[],nor:[],idx:[],uv:g.uv?[]:null}
  for(const a of r){if(!m.has(a)){m.set(a,q.pos.length/3);for(let k=0;k<3;k++){q.pos.push(P[a*3+k]);q.nor.push(N[a*3+k])}if(g.uv)q.uv.push(U[a*2],U[a*2+1])}q.idx.push(m.get(a))}
  return q
}).filter(g=>g.idx.length)
// Soft contact shade from the cabin's own shape.
{
  const tris=[],pts=[];for(const g of groups)for(const a of g.idx)tris.push(g.pos[a*3],g.pos[a*3+1],g.pos[a*3+2])
  for(const g of groups)for(let a=0;a<g.pos.length/3;a++){
    // Shade the side of a thin sheet that faces the seats.
    const p=[0,1,2].map(q=>g.pos[a*3+q]),n=[0,1,2].map(q=>g.nor[a*3+q]),s=n[0]*(eye[0]*.3-p[0])+n[1]*(eye[1]-p[1])+n[2]*(eye[2]-p[2])<0?-1:1
    pts.push(...p,...n.map(v=>v*s))
  }
  writeFileSync(B+'/ao.in',Buffer.concat([Buffer.from(new Int32Array([tris.length/9,pts.length/6]).buffer),f32(tris),f32(pts)]))
  execFileSync(B+'/ao',[B+'/ao.in',B+'/ao.out']);const ao=readFileSync(B+'/ao.out');let at=0
  for(const g of groups){g.ao=ao.subarray(at,at+g.pos.length/3);at+=g.pos.length/3}
}
const cs=Math.cos(wheel.phi),sn=Math.sin(wheel.phi)
const pack=list=>{
  let nv=0,ni=0;for(const g of list){nv+=g.pos.length/3;ni+=g.idx.length}
  const pos=new Int16Array(nv*4),nor=new Int8Array(nv*4),tint=new Uint8Array(nv*4),look=new Uint8Array(nv*4),uv=new Uint16Array(nv*2),ix=new Uint32Array(ni);let a=0,k=0
  for(const g of list){
    for(let q=0;q<g.pos.length/3;q++){
      let p=[0,1,2].map(r=>g.pos[q*3+r]),n=[0,1,2].map(r=>g.nor[q*3+r])
      if(g.turns){const y=p[1]-wheel.y,z=p[2]-wheel.z;p=[p[0]-wheel.x,cs*y+sn*z,cs*z-sn*y];n=[n[0],cs*n[1]+sn*n[2],cs*n[2]-sn*n[1]]}
      for(let r=0;r<3;r++){pos[(a+q)*4+r]=Math.round(p[r]*12000);nor[(a+q)*4+r]=Math.round(Math.max(-1,Math.min(1,n[r]))*127);tint[(a+q)*4+r]=Math.round(Math.min(1,g.rgb[r])*255)}
      tint[(a+q)*4+3]=255;look[(a+q)*4]=g.kind;look[(a+q)*4+1]=Math.round(g.gloss*255);look[(a+q)*4+2]=g.ao[q]
      if(g.uv)for(let r=0;r<2;r++)uv[(a+q)*2+r]=Math.round(Math.max(0,Math.min(1,g.uv[q*2+r]))*65535)
    }
    for(const i of g.idx)ix[k++]=i+a
    a+=g.pos.length/3
  }
  console.log('vertices',nv,'triangles',ni/3)
  return [Buffer.from(new Uint32Array([nv,ni]).buffer),...[pos,nor,tint,look,uv,ix].map(x=>Buffer.from(x.buffer))]
}
const head=Buffer.alloc(4+20*4);head.writeUInt32LE(0x314e4243,0)
;[...eye,wheel.x,wheel.y,wheel.z,wheel.phi,wheel.radius,pane.y0,pane.H,pane.w0,pane.w1,...pane.z,...roof.slice(0,3)].forEach((v,i)=>head.writeFloatLE(v,4+4*i))
const raw=Buffer.concat([head,...pack(groups.filter(g=>!g.turns)),...pack(groups.filter(g=>g.turns))]),zip=gzipSync(raw,{level:9})
writeFileSync(OUT+(which==='x50'?'cabin-7.bin':'cabin-8.bin'),zip);console.log('bytes',raw.length,'packed',zip.length)
