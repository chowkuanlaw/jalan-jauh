// Geely Coolray 2024 (sold here as the Proton X50) -> 7.car, 7-lite.car
// npm i --no-save meshoptimizer ; BUILD=dir node x50.mjs model.glb
import {load} from './load.mjs'
import {pick,bounds,outside,plate,face,build,preview} from './pack.mjs'
const OUT=new URL('../../public/models/',import.meta.url).pathname
const {parts}=load(process.argv[2])
const LIFT=.0119,ZS=.12
for(const p of parts){p.id=+p.name.replace('Object_','');p.uv=null;for(let k=0;k<p.pos.length;k+=3){p.pos[k]*=-1;p.pos[k+1]+=LIFT;p.pos[k+2]=ZS-p.pos[k+2];p.nor[k]*=-1;p.nor[k+2]*=-1}}
const tag={0:2,5:3,11:3,16:4,4:5,3:5,20:8,24:8,23:9,17:7,21:0,25:1,37:1,27:21,35:10,36:10,33:5,34:18,19:2,18:6}
// Badges and lettering: grille shield, tailgate script, spoiler "S".
const badges=new Set([35,223,212]),wheels=new Set([39,41,42,43,44,45])
// Cabin upholstery, screens and carpets.
const inside=new Set([1,2,6,7,8,9,10,12,13,14,15,26,28,29,30,31,32])
const tyre=parts.find(p=>p.id===39)
const mid=b=>[0,1,2].map(q=>(b[0][q]+b[1][q])/2)
const Rb=bounds(tyre,(x,y,z)=>x>0&&z>0),Fb=bounds(tyre,(x,y,z)=>x>0&&z<0),R=mid(Rb),F=mid(Fb),radius=(Rb[1][1]-Rb[0][1])/2
console.log({R,F,radius})
let groups=[]
for(const p of parts){
  if(badges.has(p.id)||p.mat===22||inside.has(p.mat)||/Seat|IP_|_ip_|Inner|Screen|Suspension|Hydraulic|dengdai/.test(p.path))continue
  if(p.id===45){for(let w=0;w<4;w++)groups.push(pick(p,(x,y,z)=>(z>0?0:2)+(x>0?1:0)===w,{tag:16,kind:'caliper',wheel:w}));continue}
  if(wheels.has(p.id)){groups.push(pick(p,(x,y,z)=>x>0&&z>0,{shift:R,tag:p.id===39?6:p.id===44?17:p.id===41?2:15,kind:'wheel',weight:p.id===39?1.6:1}));continue}
  const t=tag[p.mat]??3
  // Mirror glass and the reflectors in the lamp cases share a material.
  if(p.mat===27||p.mat===4&&p.pos.length)groups.push(pick(p,(x,y,z)=>z<-1.3,{tag:p.mat===27?21:5,kind:'body'}),pick(p,(x,y,z)=>z>=-1.3,{tag:p.mat===27&&Math.abs(p.pos[2])>1.3?8:5,kind:'body'}))
  else groups.push(pick(p,()=>true,{tag:t,kind:'body',weight:t===0||t===10||t===21?1.5:1}))
}
groups=groups.filter(Boolean)
const body=outside('x50',groups.filter(g=>g.kind==='body')),rest=groups.filter(g=>g.kind!=='body')
console.log('body triangles',groups.filter(g=>g.kind==='body').reduce((n,g)=>n+g.idx.length/3,0),'visible',body.reduce((n,g)=>n+g.idx.length/3,0))
const ry=[.535,.643],fy=[.44,.534]
const rz=face(body,...ry,.26,1)+.012,fz=face(body,...fy,.2,-1)-.012
console.log('plates',rz,fz)
// A plain insert covers the opening left by the grille badge.
groups=[...body,...rest,{...plate(.762,.842,-2.119,.09,-1),tag:3},plate(...ry,rz,.262,1),plate(...fy,fz,.2,-1)]
const h={hubs:[R,F],radius,frontR:radius,offset:R[0],tail:rz}
const glass={pos:body.filter(g=>g.tag===1).flatMap(g=>g.pos)}
for(const y of [1.05,1.2,1.35]){const near=(x,q)=>Math.abs(q-y)<.03;console.log('glass at',y,'front',bounds(glass,(x,q,z)=>near(x,q)&&Math.abs(x)<.3&&z<0),'rear',bounds(glass,(x,q,z)=>near(x,q)&&Math.abs(x)<.3&&z>.8),'side',bounds(glass,(x,q,z)=>near(x,q)&&x>0&&Math.abs(z)<.3)[1][0])}
const full=build(OUT+'7.car',groups,h,{body:125000,wheel:9000,err:.0022})
const lite=build(OUT+'7-lite.car',groups,h,{body:25000,wheel:1700,err:.011})
if(process.env.PREVIEW)for(const [n,q] of [['full',full],['lite',lite]])preview(process.env.PREVIEW+'-'+n+'.ras',q,h,g=>({0:[.7,.2,.15],1:[.1,.2,.3],2:[.1,.1,.1],3:[.2,.2,.2],4:[.7,.7,.75],5:[.9,.9,.9],6:[.07,.07,.07],8:[.7,0,0],9:[1,.1,.2],10:[1,1,.6],11:[1,1,1],15:[.3,.3,.35],16:[1,.2,.1],21:[.4,1,1]})[g.tag]||[1,0,1])
