import {readFileSync} from 'fs'
export function load(file){const b=readFileSync(file),n=b.readUInt32LE(12),j=JSON.parse(b.subarray(20,20+n)),bin=b.subarray(28+n)
const acc=i=>{const a=j.accessors[i],v=j.bufferViews[a.bufferView],k={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type],A={5126:Float32Array,5125:Uint32Array,5123:Uint16Array}[a.componentType],B=A.BYTES_PER_ELEMENT,st=v.byteStride||k*B,o=new A(a.count*k),off=(v.byteOffset||0)+(a.byteOffset||0),f={5126:'readFloatLE',5125:'readUInt32LE',5123:'readUInt16LE'}[a.componentType];for(let i=0;i<a.count;i++)for(let q=0;q<k;q++)o[i*k+q]=bin[f](off+i*st+q*B);return o}
const mul=(A,B)=>{const o=Array(16).fill(0);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=A[k*4+r]*B[c*4+k];return o}
const trs=d=>{const [x,y,z,w]=d.rotation||[0,0,0,1],s=d.scale||[1,1,1],t=d.translation||[0,0,0];return [(1-2*(y*y+z*z))*s[0],2*(x*y+z*w)*s[0],2*(x*z-y*w)*s[0],0,2*(x*y-z*w)*s[1],(1-2*(x*x+z*z))*s[1],2*(y*z+x*w)*s[1],0,2*(x*z+y*w)*s[2],2*(y*z-x*w)*s[2],(1-2*(x*x+y*y))*s[2],0,...t,1]}
const parts=[];(function walk(i,M,path){const d=j.nodes[i];M=mul(M,d.matrix||trs(d));path=path+'/'+d.name
if(d.mesh!=null)for(const p of j.meshes[d.mesh].primitives){const P=acc(p.attributes.POSITION),Q=acc(p.attributes.NORMAL),pos=new Float32Array(P.length),nor=new Float32Array(P.length)
const [a,b,c,,e,f,g,,h,k,l]=M,det=a*(f*l-g*k)-b*(e*l-g*h)+c*(e*k-f*h),I=[(f*l-g*k)/det,(g*h-e*l)/det,(e*k-f*h)/det,(c*k-b*l)/det,(a*l-c*h)/det,(b*h-a*k)/det,(b*g-c*f)/det,(c*e-a*g)/det,(a*f-b*e)/det]
for(let q=0;q<P.length;q+=3){for(let r=0;r<3;r++)pos[q+r]=M[r]*P[q]+M[4+r]*P[q+1]+M[8+r]*P[q+2]+M[12+r];const u=[0,1,2].map(r=>I[r]*Q[q]+I[3+r]*Q[q+1]+I[6+r]*Q[q+2]),m=Math.hypot(...u)||1;for(let r=0;r<3;r++)nor[q+r]=u[r]/m}
const idx=p.indices!=null?Uint32Array.from(acc(p.indices)):Uint32Array.from({length:P.length/3},(_,i)=>i);parts.push({name:d.name,path,mat:p.material,pos,nor,idx,uv:p.attributes.TEXCOORD_0!=null?acc(p.attributes.TEXCOORD_0):null,flip:det<0})}
for(const c of d.children||[])walk(c,M,path)})(j.scenes[j.scene||0].nodes[0],[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],'')
return {json:j,parts}}
export const box=p=>{const lo=[9e9,9e9,9e9],hi=[-9e9,-9e9,-9e9];for(let k=0;k<p.pos.length;k++){lo[k%3]=Math.min(lo[k%3],p.pos[k]);hi[k%3]=Math.max(hi[k%3],p.pos[k])}return [lo,hi]}
