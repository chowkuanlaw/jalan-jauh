// Swaps the Mediterranean cypresses at the lighthouse for coconut palms.
//   node tools/istana/tanjung.mjs <original stella.bin> [output]
// Local axes of the file: x right of the road, y along it, z up.
import {readFileSync,writeFileSync} from 'node:fs'
import {kelapa} from './kelapa.mjs'
const b=readFileSync(process.argv[2]),{hypot,round,min,max}=Math
const palms=[ // x, y, foot, height
  [-8.2,-74.6,.8,8.2],[-7.9,-62,.8,10.2],[-7.1,-59.4,.6,8.6],[-7.2,-44,1.2,10.6],[-7.2,-41.4,1.3,8.4],[-7.2,-40.2,.8,0],[-7.2,-5.1,1.1,8.8],
  [-8.1,69,2.5,8.8],[-7.1,82.7,2.9,8],[-5.2,98.4,4.2,9.4],[8.2,-44,4.7,8.6],[8.4,-16,2.6,8.4],[8.3,8.1,2.9,9],[7.2,12,2.2,7.2],
  [-52,58.4,-1.9,7.6],[-54.9,63.3,-2.3,9],[-51.8,73.3,-1.8,6.4],[-38.5,78.5,-2,7],[-33.8,77.4,-2.2,6.2]]
const near=(x,y,z)=>palms.some(p=>hypot(p[0]-x,p[1]-y)<1.7&&z>p[2]-.4)
const out=[b.subarray(0,20)];let o=20
for(let k=0;k<b.readUInt32LE(4);k++){
  const head=b.subarray(o,o+16),name=b.toString('ascii',o,o+8).split('\0')[0],n=b.readUInt32LE(o+8),ni=b.readUInt32LE(o+12);o+=16
  const V=Array.from({length:n},(_,i)=>b.subarray(o+i*18,o+i*18+18));o+=n*18
  const I=Array.from({length:ni},(_,i)=>b.readUInt16LE(o+i*2));o+=ni*2
  // Whole cards or cones go, never single corners
  const root=V.map((_,i)=>i),find=i=>{while(root[i]!==i)i=root[i]=root[root[i]];return i}
  for(let i=0;i<ni;i+=3){root[find(I[i+1])]=find(I[i]);root[find(I[i+2])]=find(I[i])}
  const box={};V.forEach((v,i)=>{const q=box[find(i)]??=[0,0,0,0];q[0]++;for(let a=0;a<3;a++)q[a+1]+=v.readInt16LE(a*2)/256})
  const gone=V.map((v,i)=>{const t=v[13],q=box[find(i)];return t===28||(t===12||t===6&&palms.some(p=>hypot(p[0]-q[1]/q[0],p[1]-q[2]/q[0])<.95))&&near(q[1]/q[0],q[2]/q[0],q[3]/q[0])})
  const nv=[],ni2=[],map=new Map(),put=buf=>{nv.push(buf);return nv.length-1}
  for(let i=0;i<ni;i+=3){if(gone[I[i]])continue;for(let a=0;a<3;a++){const q=I[i+a];if(!map.has(q))map.set(q,put(V[q]));ni2.push(map.get(q))}}
  if(['Near','Green','Far'].includes(name))for(const [j,[x,y,z,H]] of palms.entries()){
    if(!H)continue
    const far=name==='Far',{tree,trunk}=kelapa(101+j*13,H,far?{fronds:10,parts:2,sides:5,rings:4,lean:1.1}:{lean:1.1,fronds:23}),v=tree.v,want=i=>far||(i<trunk)===(name==='Near'),m=new Map()
    for(let i=0;i<tree.i.length;i+=3){
      if(!want(tree.i[i]))continue
      for(let a=0;a<3;a++){const q=tree.i[i+a];if(!m.has(q)){
        const p=v.slice(q*12,q*12+12),r=Buffer.alloc(18),wood=q<trunk,s=p[9]*p[10]
        // the mesh is y-up; the site is z-up with y forwards
        ;[p[0]+x,-p[2]+y,p[1]+z].forEach((c,e)=>r.writeInt16LE(round(c*256),e*2))
        const uv=wood?[p[6]*1,p[7]*2]:far?[.5,.4]:[(p[6]-.25)*4,(p[7]-.5)*4]
        r.writeInt16LE(round(uv[0]*256),6);r.writeInt16LE(round(uv[1]*256),8)
        ;[p[3],-p[5],p[4]].forEach((c,e)=>r.writeInt8(max(-127,min(127,round(c*127))),10+e))
        r[13]=wood?5:far?28:44
        ;(wood?[172,156,134]:far?[250,255,190]:[220,220,220]).forEach((c,e)=>r[14+e]=max(0,min(255,round(c*(wood?p[9]:s)))))
        m.set(q,put(r))}
        ni2.push(m.get(q))}
    }
  }
  if(nv.length>65535)throw Error(name+' is too large')
  const h=Buffer.from(head);h.writeUInt32LE(nv.length,8);h.writeUInt32LE(ni2.length,12)
  out.push(h,...nv,Buffer.from(new Uint16Array(ni2).buffer));console.log(name,n,'→',nv.length,'vertices',ni/3,'→',ni2.length/3,'triangles')
}
out.push(b.subarray(o))
writeFileSync(process.argv[3]??new URL('../../public/models/stella.bin',import.meta.url),Buffer.concat(out))
