import {BufferAttribute} from 'three'

// The three compartments were modelled with the wheel on the left. Malaysian
// cars have it on the right. Each vertex gets one of three treatments:
//   mirrored  the dashboard, doors, door mirrors, console, seats and trim
//   shifted   the instruments, stalks, paddles and pedals, which must keep
//             their left-to-right order in front of the driver
//   as built  bonnet, wipers and the gear lever's own gate
// `hand` holds (1 when mirrored, shift in metres, sum for reversing U).
// Meshes without the attribute read zeros, so the wheel and gloves stay put.
export const driverX=.345
const lettered=new Set([21,22,24,25,54,55,56])
const outside=new Set([18,26,27,40,41,42,43])
export function rightHandDrive(g){
  const p=g.attributes.position,f=g.attributes.finish.array,uv=g.attributes.uv.array,index=g.index.array,n=p.count
  const parent=Int32Array.from({length:n},(_,i)=>i)
  const root=i=>{while(parent[i]!==i)i=parent[i]=parent[parent[i]];return i}
  for(let i=0;i<index.length;i+=3){
    parent[root(index[i])]=root(index[i+1])
    parent[root(index[i+1])]=root(index[i+2])
  }
  const parts=new Map(),lo=[0,0,0],hi=[0,0,0]
  for(let i=0;i<n;i++){
    const r=root(i)
    let q=parts.get(r)
    if(!q)parts.set(r,q={m:f[3*i],role:Math.round(f[3*i+2]),lo:[9,9,9],hi:[-9,-9,-9],u:[9,-9]})
    for(let j=0;j<3;j++){
      const v=p.array[3*i+j]
      if(v<q.lo[j])q.lo[j]=v
      if(v>q.hi[j])q.hi[j]=v
    }
    q.u[0]=Math.min(q.u[0],uv[2*i]);q.u[1]=Math.max(q.u[1],uv[2*i])
  }
  const within=(q,...box)=>box.every((v,k)=>k%2?q.hi[k>>1]<=v:q.lo[k>>1]>=v)
  for(const q of parts.values()){
    const r=q.role
    if(r===9||r===10)q.hand=[1,0,lettered.has(q.m)?q.u[0]+q.u[1]:0]
    else if(r===14||outside.has(q.m)||within(q,-.062,.062,.42,.47,-.32,-.09))q.hand=[0,0,0]
    else if(r>0||within(q,-.575,-.115,.72,.92,-.64,-.32))q.hand=[0,2*driverX,0]
    // Fan speeds on the classic's slider: raised numerals, so keep their order.
    else if(q.m===61&&within(q,0,.085,.49,.505,-.385,-.36))q.hand=[0,-.082,0]
    else q.hand=[1,0,lettered.has(q.m)?q.u[0]+q.u[1]:0]
  }
  const hand=new Float32Array(3*n)
  for(let i=0;i<n;i++)hand.set(parts.get(root(i)).hand,3*i)
  g.setAttribute('hand',new BufferAttribute(hand,3))
  return g
}
