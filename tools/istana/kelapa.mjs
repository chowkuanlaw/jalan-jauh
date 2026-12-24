// Coconut palm: a leaning ringed trunk under a crown of drooping fronds.
import {Vector3 as V} from 'three'
import {Tree,polar} from '../hutan/build.mjs'
const {sin,cos,min,max,PI}=Math,mix=(a,b,t)=>a+(b-a)*t
export function kelapa(seed,H,{fronds=26,parts=4,sides=9,rings=9,lean=1.4,size=1}={}){
  const t=new Tree(seed),dir=t.u(0,PI*2),at=k=>new V(cos(dir)*lean*k*k,mix(-.5,H,k),sin(dir)*lean*k*k)
  const spine=Array.from({length:rings},(_,k)=>at(k/(rings-1)))
  t.tube(spine,(k)=>{const q=k/(rings-1);return (.19-.075*q+.17*max(0,.14-q)*5)*(k%2?1.04:.97)*size},sides,{ao:k=>mix(.95,.6,(k/(rings-1))**5),scale:.8})
  const trunk=t.n,top=at(1)
  for(let k=0;k<fronds;k++){
    const age=k/(fronds-1),a=k*2.39996+t.u(-.12,.12),L=mix(2.7,3.7,min(1,age*2.4))*t.u(.92,1.08)*size,W=.8*size*t.u(.9,1.1)
    const out=polar(a,0),shade=mix(1.12,.76,age)*t.u(.94,1.06)
    let el=mix(1.3,-.5,age**.8)+t.u(-.08,.08)
    const p=[top.clone().addScaledVector(out,.1).add(new V(0,.12-.25*age,0))],d=[]
    for(let j=0;j<parts;j++){const q=polar(a,el);d.push(q);p.push(p[j].clone().addScaledVector(q,L/parts));el-=mix(.2,.66,j/parts)*(4/parts)*(el<-1?.2:1)}
    const across=new V(-sin(a),0,cos(a)),twist=t.u(-.3,.3)
    for(const w of [-1,1])for(let j=0;j<parts;j++){
      const uv=(x,q)=>[.25+.0012+(.5+x*.5)*.2476,.5+.0012+q*.2476]
      const wing=i=>{const q=d[min(i,parts-1)].clone().add(d[max(i-1,0)]).normalize(),up=across.clone().cross(q).normalize();if(up.y<0)up.negate()
        const x=across.clone().multiplyScalar(w*cos(twist*w-.62)).addScaledVector(up,sin(twist*w-.62))
        return {p:p[i].clone().addScaledVector(x,W),n:up.clone().addScaledVector(across,w*.35).addScaledVector(out,.25).normalize()}}
      const A=wing(j),B=wing(j+1),q0=j/parts,q1=(j+1)/parts
      t.quad([p[j],A.p,p[j+1],B.p],[A.n,A.n,B.n,B.n],[uv(0,q0),uv(w,q0),uv(0,q1),uv(w,q1)],[mix(.45,1,q0**.6)*mix(1,.82,age),mix(.45,1,q1**.6)*mix(1,.82,age)],shade,[1,1])
    }
  }
  return {tree:t,trunk,top}
}
