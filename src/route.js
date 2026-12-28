import {Vector3, MathUtils} from 'three'
import {onCircuit,onCity,circuitName,startLaps} from './venue.js'
import sepang from './sepang.js'
import kota from './kota.js'
const survey=onCity?kota:sepang
export const {clamp,lerp}=MathUtils
export const mix=lerp
export const TAU=Math.PI*2
// On the circuit the laps are laid end to end: distance keeps counting while
// the road repeats. A stage is one lap, and the timing line is LINE metres
// after the point where the grid begins. LENGTH follows the number of laps.
export const LINE=onCircuit?60:0
export const STAGE=onCircuit?survey.lap:4000, CHUNK=80, PAVE=4.25, RAIL=4.68, CROWN=onCircuit?0:.00117
export const MAX_LAPS=99
export const GRID_L=onCircuit?3.4:1.67
// Distance along the road from b to a. A lapped car on the same piece of
// track counts as close, however many laps lie between the two.
export const lapsApart=onCircuit?(a,b)=>Math.round((a-b)/STAGE)*STAGE:()=>0
export const gapTo=onCircuit?(a,b)=>a-b-lapsApart(a,b):(a,b)=>a-b
export let laps=startLaps
export let LENGTH=onCircuit?LINE+laps*STAGE:24000
// An event can use part of the road: a sprint between two timing gates.
export let ORIGIN=0
export let FINISH=LENGTH
export const sprints=onCircuit?[]:[
  {name:'Full road',from:0,to:LENGTH},{name:'Tasik sprint',from:0,to:4000},{name:'Kampung sprint',from:8000,to:12000},
  {name:'Titiwangsa sprint',from:16000,to:20000},{name:'Senja sprint',from:20000,to:LENGTH}
]
export function setSprint(i=0){
  if(onCircuit){ORIGIN=0;FINISH=LENGTH;return}
  const r=sprints[i]??sprints[0]
  ORIGIN=r.from;FINISH=r.to
}
export function setLaps(n){
  if(!onCircuit)return
  laps=Math.max(1,Math.min(MAX_LAPS,n|0))
  LENGTH=LINE+laps*STAGE
  FINISH=LENGTH
  sections.splice(0,sections.length,...lapList())
}
const lapList=()=>Array.from({length:laps},(_,i)=>({name:'Lap '+(i+1),label:circuitName,start:LINE+i*STAGE}))
export const sections=onCircuit?lapList():[
  {name:'Tasik Kenyir',label:'Lakeside',start:0},
  {name:'Hutan Belum',label:'Old forest',start:4000},
  {name:'Kampung Muara',label:'The villages',start:8000},
  {name:'Lembah Bertam',label:'Upper valley',start:12000},
  {name:'Banjaran Titiwangsa',label:'Mountain pass',start:16000},
  {name:'Pantai Senja',label:'Sunset coast',start:20000}
]
export const finishName=onCircuit?'Finish':'Tanjung Senja'
export const tunnels=onCircuit?[]:[[1472,1648],[5352,5512],[7112,7352],[10400,10560],[12912,13128],[14800,14944],[16312,16720],[19040,19144],[21136,21336],[22960,23152]]
export const bridges=onCircuit?[]:[[712,1032],[2896,3128],[5896,6080],[8936,9312],[11304,11576],[14104,14456],[17832,18144],[19712,19928],[20600,20976],[22520,22704],[23592,23792]]
export const towns=onCircuit?[]:[[2096,2392],[3248,3520],[7792,8544],[9632,9920],[10720,11112],[12128,12400],[15304,15648],[18640,18840],[21456,21920],[23232,23472]]
export const creeks=onCircuit?[]:[[3720,4676],[4968,5264]]
export const forests=onCircuit?[]:[[185,593],[1100,1440],[1730,1920],[2512,2776],[3696,5312],[5528,5856],[6224,7056],[7384,7624],[9440,9592],[11592,11960],[12600,12880],[13296,13904],[15016,15208],[15920,16200],[18360,18592],[19360,19648],[22064,22416]]
export const ranges=(d,arr,pad=0)=>{
  for(let i=0;i<arr.length;i++){
    const a=arr[i]
    if(d<a[0]-pad)return null
    if(d<=a[1]+pad)return a
  }
  return null
}
export function smooth(a,b,x){
  const f=clamp((x-a)/(b-a),0,1)
  return f*f*(3-2*f)
}
export function blend(d,list,pad){
  const m=ranges(d,list,pad)
  return m?smooth(-pad,0,Math.min(d-m[0],m[1]-d)):0
}
export function random(seed){
  let x=seed|0
  return ()=>{
    x=x+0x6d2b79f5|0
    let t=Math.imul(x^x>>>15,1|x)
    t=t+Math.imul(t^t>>>7,61|t)^t
    return ((t^t>>>14)>>>0)/4294967296
  }
}
function hash(i){
  let k=Math.imul(i^0x51b7028f,0x68e31da4)
  k=Math.imul(k^(k>>>14),0x1b56c4e9)
  return ((k^k>>>13)>>>0)/2147483648-1
}
export function noise(x,z){
  const i=Math.floor(x),j=Math.floor(z),fx=smooth(0,1,x-i),fz=smooth(0,1,z-j)
  const k=i+j*9311
  return mix(mix(hash(k),hash(k+1),fx),mix(hash(k+9311),hash(k+9312),fx),fz)
}
export const stageAt=d=>clamp(Math.floor((d-LINE)/STAGE),0,sections.length-1)
export function timeStr(t){
  if(!(t>=0)||!Number.isFinite(t))return '–:––.–––'
  const ms=Math.floor(t*1000+1e-6)
  return String(Math.floor(ms/60000)).padStart(2,'0')+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0')
}
// All world queries share the same arc length table. Positive offset is the uphill shoulder.
const pad=onCircuit?0:1600, size=onCircuit?STAGE+3:24000+pad*2+10
const X=new Float64Array(size), Z=new Float64Array(size), Y=new Float64Array(size),
      A=new Float64Array(size), K=new Float64Array(size), S=new Float64Array(size), B=new Float64Array(size)
const elevation=[
  [-1700,48],[-200,68],[0,62],[181,55],[530,61],[1130,85],[1600,67],[2270,34],[2690,25],[2970,39],[3500,20],[4040,38],
  [4700,71],[4960,68],[5540,95],[5910,121],[6400,99],[6760,103],[7350,57],[7800,26],[8400,11],[8750,24],[9170,29],[9610,18],[10106,36],[10740,62],[11060,65],[11450,88],[11720,79],[12410,117],
  [13190,174],[13600,185],[14180,217],[14600,198],[15500,267],[15940,289],[16380,322],[16700,338],[17440,354],[18000,326],[18300,301],[18880,278],[19400,242],[19770,214],[20100,222],[20600,184],[21030,163],[21440,135],[22040,119],[22540,83],[23010,75],[23400,47],[23870,58],[24180,65],[25700,72]
]
function sampleSpline(points,d,i){
  const [a,y]=points[i], [b,t]=points[i+1], [c,r]=points[Math.max(0,i-1)], [e,q]=points[Math.min(i+2,points.length-1)]
  const f=(d-a)/(b-a)
  const m0=(t-r)*(b-a)/(b-c),m1=(q-y)*(b-a)/(e-a)
  return mix(y,t,f*f*(3-2*f))+f*(1-f)*((1-f)*m0-f*m1)
}
const initHeading=[[-1700,0],[-440,-.16],[-189,.31],[-76,-.028],[-12,-.009],[5,.007],[73,.395],[105,.48],[190,-.281],[235,-.336],[317,.385],[376,.416],[468,-.174],[552,-.465],[661,.199],[721,.192],[851,-.354],[999,-.196]]
// One lap, one sample per metre, from the survey in sepang.js.
const unpack=(list,scale)=>{let v=0;return Float64Array.from(list,(x,i)=>(v=i?v+x:x)/scale)}
const around=(list,step,i)=>{ // smooth lookup in a closed list
  const n=list.length,x=((i/step)%n+n)%n,j=Math.floor(x),f=x-j,last=n*step>STAGE?(STAGE-(n-1)*step)/step:1
  const g=j===n-1?Math.min(1,f/last):f
  return mix(list[j],list[(j+1)%n],g)
}
const track=onCircuit?{right:new Float64Array(STAGE),left:new Float64Array(STAGE),line:new Float64Array(STAGE),bend:new Float64Array(STAGE),
  wallR:new Float64Array(STAGE),wallL:new Float64Array(STAGE),kerbR:new Float64Array(STAGE),kerbL:new Float64Array(STAGE)}:null
let around360=0
function buildLap(){
  const n=STAGE,x=unpack(survey.x,100),y=unpack(survey.y,100),z=unpack(survey.z,100)
  const at=i=>((i-LINE)%n+n)%n // the grid starts LINE metres before the line
  const r=unpack(survey.r,100),l=unpack(survey.l,100),line=unpack(survey.line,100),wr=unpack(survey.wr,10),wl=unpack(survey.wl,10)
  // The centimetre survey carries a little noise. Average the heading.
  const raw=new Float64Array(n)
  for(let i=0;i<n;i++){const a=(i+n-1)%n,b=(i+1)%n;raw[i]=Math.atan2(x[b]-x[a],y[b]-y[a])}
  for(let i=1;i<n;i++)raw[i]+=Math.round((raw[i-1]-raw[i])/TAU)*TAU
  around360=TAU*Math.round((raw[n-1]-raw[0])/TAU)
  const smoothed=i=>{let s=0,w=0;for(let j=-9;j<=9;j++){const k=i+j,g=Math.exp(-j*j/24),m=((k%n)+n)%n;s+=g*(raw[m]+Math.floor(k/n)*around360);w+=g}return s/w}
  const first=smoothed(at(0))
  for(let i=0;i<size;i++){
    const m=at(i)
    let h=smoothed(m)-first
    h+=(i>=LINE?around360:0)+Math.floor(Math.max(0,i-LINE)/n)*around360
    X[i]=x[m]-x[at(0)];Z[i]=-(y[m]-y[at(0)]);A[i]=h+first;Y[i]=around(z,4,m)+16
  }
  const wrap=(list,i)=>i<0?list[i+n]-(list===A?around360:0):i>=n?list[i-n]+(list===A?around360:0):list[i]
  for(let i=0;i<size;i++){
    const m=i%n
    S[i]=(wrap(Y,(m+1)%n)-wrap(Y,(m+n-1)%n))*.5
    K[i]=(wrap(A,m+1)-wrap(A,m-1))*.5
  }
  for(let i=0;i<n;i++){
    const m=at(i)
    B[i]=clamp((wrap(A,i+15)-wrap(A,i-15))*-.05,-.028,.028)
    track.right[i]=around(r,4,m);track.left[i]=around(l,4,m);track.line[i]=around(line,2,m)
    track.wallR[i]=around(wr,4,m);track.wallL[i]=around(wl,4,m)
  }
  for(let i=n;i<size;i++)B[i]=B[i-n]
  // Path of the racing line: its own curvature decides how fast a bend is.
  const px=new Float64Array(n),pz=new Float64Array(n)
  for(let i=0;i<n;i++){px[i]=X[i]+Math.cos(A[i])*track.line[i];pz[i]=Z[i]+Math.sin(A[i])*track.line[i]}
  const w=8
  for(let i=0;i<n;i++){
    const a=(i+n-w)%n,b=(i+w)%n,ux=px[i]-px[a],uz=pz[i]-pz[a],vx=px[b]-px[i],vz=pz[b]-pz[i]
    track.bend[i]=Math.atan2(ux*vz-uz*vx,ux*vx+uz*vz)/(.5*(Math.hypot(ux,uz)+Math.hypot(vx,vz)))
  }
  // Kerbs line the inside of each bend and the way out of it.
  for(let i=0;i<n;i++){
    let inR=0,inL=0
    for(let j=-26;j<=26;j+=2){const k=K[(i+j+n)%n];inR=Math.max(inR,k);inL=Math.max(inL,-k)}
    for(let j=14;j<=70;j+=4){const k=K[(i-j+n)%n];inR=Math.max(inR,-k);inL=Math.max(inL,k)}
    track.kerbR[i]=onCity?0:smooth(.0035,.0055,inR);track.kerbL[i]=onCity?0:smooth(.0035,.0055,inL)
  }
}
function buildPath(){
  const nodes=initHeading.slice()
  const rng=random(0xd66e21)
  let d=999,a=-.196
  while(d<LENGTH+pad+20){
    const sec=stageAt(d)
    const twist=[.9,.93,.84,1.04,1.16,.90][sec]
    const b=rng()>.73?a*.48+(rng()-.5)*.51:-Math.sign(a||1)*(.15+rng()*.57)*twist
    const span=Math.max(Math.abs(a-b)*[118,107,132,100,86,111][sec],(74+rng()**2*125)/twist)
    d+=span
    nodes.push([d,b]);a=b
    if(rng()<.21){
      d+=28+26*rng()
      a*=.945; nodes.push([d,a])
    }
  }
  let gi=0,hi=0
  for(let i=0;i<size;i++){
    const d=i-pad
    while(d>nodes[gi+1][0])gi++
    while(d>elevation[hi+1][0])hi++
    A[i]=sampleSpline(nodes,d,gi)
    Y[i]=sampleSpline(elevation,d,hi)+1.55*Math.sin(.019*d+.16)+.8*Math.sin(.0083*d+.51)+.117*Math.sin(d*.047)
    if(i>0){
      const theta=(A[i-1]+A[i])*.5
      const len=Math.sqrt(1-(Y[i]-Y[i-1])**2)
      X[i]=X[i-1]+Math.sin(theta)*len;Z[i]=Z[i-1]-Math.cos(theta)*len
    }
  }
  for(let i=1;i<size-1;i++){
    S[i]=(Y[i+1]-Y[i-1])*.5
    K[i]=(A[i+1]-A[i-1])*.5
    B[i]=clamp((A[Math.min(size-1,i+15)]-A[Math.max(0,i-15)])*-.114,-.065,.065)
  }
  const ox=X[pad],oz=Z[pad]
  for(let i=0;i<size;i++){X[i]-=ox;Z[i]-=oz}
}
if(onCircuit)buildLap()
else buildPath()
const lapOf=d=>Math.floor(d/STAGE)
const get=onCircuit?(data,d)=>{const a=d-lapOf(d)*STAGE,i=Math.floor(a);return mix(data[i],data[i+1],a-i)}
  :(data,d)=>{const a=clamp(d+pad,1,size-3),i=Math.floor(a);return mix(data[i],data[i+1],a-i)}
export const heading=onCircuit?d=>get(A,d)+lapOf(d)*around360:d=>get(A,d)
const ring=(data,d)=>{const a=d-lapOf(d)*STAGE,i=Math.floor(a);return mix(data[i],data[(i+1)%STAGE],a-i)}
// Half width of the tarmac, distance to the barrier and strength of the kerb,
// on the left (side < 0) or right.
export const halfWidth=(d,side)=>onCircuit?ring(side<0?track.left:track.right,d):PAVE
export const wallAt=(d,side)=>onCircuit?ring(side<0?track.wallL:track.wallR,d):RAIL
export const kerbAt=(d,side)=>onCircuit?ring(side<0?track.kerbL:track.kerbR,d):0
export const racingLine=d=>onCircuit?ring(track.line,d):0
export const lineCurve=d=>onCircuit?ring(track.bend,d):curve(d)
export const KERB=1.25
// What a wheel stands on away from the tarmac: kerb, grass and gravel, 0 to 1.
export function footing(d,l,out={}){
  const side=l<0?-1:1,x=Math.abs(l),edge=halfWidth(d,side),beyond=x-edge,kerb=kerbAt(d,side)
  const lip=KERB*kerb
  out.kerb=beyond>-.05&&beyond<KERB?kerb*smooth(-.05,.12,beyond):0
  out.grass=onCity?0:smooth(lip-.05,lip+.35,beyond)
  const room=wallAt(d,side)-edge
  out.gravel=room>13?smooth(5.2,7.4,beyond)*smooth(13,17,room):0
  return out
}
export const grade=d=>get(S,d), altitude=d=>get(Y,d), curve=d=>get(K,d), bank=d=>get(B,d)
export function roadPoint(d,l=0,h=0,target=new Vector3()){
  const a=heading(d)
  return target.set(get(X,d)+l*Math.cos(a),get(Y,d)+h+l*bank(d),get(Z,d)+l*Math.sin(a))
}
export function direction(d,target=new Vector3()){
  const a=heading(d)
  return target.set(Math.sin(a),grade(d),-Math.cos(a)).normalize()
}
export function sidePoint(d,l,h=0,target=new Vector3()){
  if(onCircuit)return roadPoint(d,l,h,target)
  const limited=clamp(l,-32,32)
  roadPoint(d,limited,h,target)
  target.x+=l-limited
  return target
}
export const creekExtent=d=>blend(d,creeks,31)
export const creekWidth=d=>10.84+1.38*noise(d*.034,932)+.516*noise(d*.093,388)
// Sample the longitudinal profile through a monotone warp. Closely
// spaced contours form little pools and rapids without reversing the flow.
export const creekHead=d=>altitude(d+1.538*Math.sin(.45*d)+.171*Math.sin(1.34*d))-.388+bank(d)*5.25
// Uneven banks left by the plough. Their height also controls the snow
// coverage in the ground material. Keep the kerbs and bridge joints clear.
export function drift(d,l){
  if(d<16732||d>18344)return 0
  const width=Math.abs(l)
  if(width<4.53||width>8.38)return 0
  const verge=smooth(4.53,5.25,width)*(1-smooth(5.41,8.38,width))
  const line=smooth(16732,16926,d)*(1-smooth(17980,18344,d))*(1-blend(d,bridges,35))
  const pile=noise(d*.056,Math.sign(l)*8+.047*width)+.313*noise(d*.311,l*.651)
  return (.023+.287*smooth(-.223,.794,pile))*line*verge
}
export function terrainHeight(d,l){
  if(onCircuit)return altitude(d)+l*bank(d)
  if(l< -32){
    // Continue the road section down to the actual water level. The old
    // profile resumed climbing offshore and was cut off at a constant
    // offset, leaving angular yellow wedges across the mouth of a bay.
    if(l<=-166)return -7
    const edge=terrainHeight(d,-32)
    if(edge<0)return -7
    const wood=blend(d,forests,76)
    const broad=noise(d*.0082,62.59),bay=noise(d*.021,19.36)
    const span=clamp(7+Math.pow(edge,.863)*1.32+wood*18+broad*18+bay*9,13,142)
    const x=-l-32
    const along=noise(d*.052,x*.039)+.47*noise(d*.119,x*.092)
    const f=(x+smooth(0,22,x)*(along*4.32+2.35*noise(d*.155,x*.182)))/span
    const rough=(3.47*along+7.82*broad+4.31*bay+2.64*noise(d*.029,x*.031))*smooth(0,13,x)
    // Shadowed ribs alternate with lower coves. Even in heavily wooded
    // areas the outermost points meet the lake on an irregular contour.
    const rib=1.-Math.abs(noise(.034*d+x*.006,x*.032))
    // Vertical curtains at the end of a gallery used to read as straight
    // triangular ramps across the lake. Interleave a short crest, steeper
    // joint faces and a longer foot of loose stone. The surface still
    // shares its first point with the regularly spaced verge survey.
    const cap=smooth(47,108,edge)
    const fault=noise(d*.031+x*.014,104.31+x*.022)
    const offset=.107*cap*fault+.041*noise(d*.137,x*.053)
    const front=f+offset*smooth(0,.26,f)
    const scar=.221*smooth(-.04,.261,front)+.493*smooth(.192,.424,front)+
               .213*smooth(.373,.767,front)+.073*smooth(.61,.931,front)
    const fall=mix(f,scar,.802*cap*smooth(0,7,x))
    const fluting=(rib-.558)*6.7+noise(d*.162,x*.263)*2.61
    const base=rough*(1.-smooth(.78,1.08,f))
    const shoulder=smooth(0,.157,f)*(1.-smooth(.54,1.,f))
    const y0=edge*(1.-fall)+base+shoulder*(rib*7.9-6.+cap*fluting*1.72)
    return mix(clamp(y0,-7,Math.max(6,edge+3)), -7, smooth(107,134,x))
  }
  const a=Math.max(0,Math.abs(l)-PAVE)
  const rocky=(noise(d/21,l/9)+.55*noise(d/7,l/3)+.2*noise(d/2,l/1.26))*Math.min(3.1,.07+a*.128)
  const viaduct=blend(d,bridges,24)
  const village=blend(d,towns,32)
  const wood=blend(d,forests,76)
  const cliff=blend(d,tunnels,35)
  const gradeBias=bank(d)*clamp(l,-32,32)
  let height
  if(l>0){
    const strength=.87+.31*Math.cos(d*.021)+.56*noise(d/83,15)
    height=.043+Math.max(0,a-.95)*(.78+.36*strength)*Math.max(.16,strength)
    height+=rocky+.14*noise(d*.24,l*.2)
    height+=smooth(.6,10,a)*cliff*11.6
    height=mix(height,Math.max(0,a-14)*1.07+.01+rocky*.16,village)
    if(d>3686&&d<5296&&l<21){
      const ext=creekExtent(d)
      if(ext>0){
        const end=creekWidth(d)
        const channel=smooth(5.03,6.55,l)*(1-smooth(end-1.62,end+.57,l))
        const flood=creekHead(d)-altitude(d)-gradeBias-.44+rocky*.212
        const rise=.113+Math.max(0,l-end)*(.87+strength*.722)+rocky*.678
        const slope=mix(rise,height,smooth(end+2.35,20.,l))
        height=mix(height,mix(slope,flood,channel),ext*smooth(4.93,5.51,l))
      }
    }
  }else{
    const slope=1.09+.35*noise(d*.009,52)
    height=.01-Math.max(0,a-1.11)*slope+rocky
    height=mix(height,Math.max(0,a-1.32)*(.35+noise(d*.019,42)*.32)+rocky*1.29,wood*.98)
    height=mix(height,.01+rocky*.11-Math.max(0,a-14)*1.17,village*.78)
    height=mix(height,Math.max(0,a-.33)*1.41+rocky+11*smooth(.8,8,a),cliff)
  }
  const y=altitude(d)+gradeBias-.038+smooth(0,.84,a)*height+drift(d,l)
  // The cut under a bridge is full width beneath the deck. Farther
  // out, gullies meet it at oblique angles. Keep the abutments fixed.
  const west=smooth(10,32,-l)
  let notch=viaduct
  if(west&&ranges(d,bridges,56)){
    const swale=blend(d,bridges,39+12*noise(d*.038,l*.147))
    notch=mix(viaduct,swale,west)
  }
  let final=mix(y,Math.min(-3,y-51),notch)
  if(l>25){
    const p=sidePoint(d,l)
    const n=noise(p.x*.006,p.z*.006)
    const far=altitude(d)+10+Math.min(126,l*.433)*(.68+.56*n)+noise(d*.019,l*.052)*6
    final=mix(final,far,smooth(25,84,l))
  }
  if(l< -29)final-=(-(l+29)/54)*Math.max(0,final+5)*.81
  return final
}
export function groundPoint(d,l,h=0){
  const v=sidePoint(d,l);v.y=terrainHeight(d,l)+h
  return v
}
export function tunnelShade(d){
  const m=ranges(d,tunnels,9)
  return m?smooth(-7,9,Math.min(d-m[0],m[1]-d)):0
}
// Metres left to show the driver. Practice has no finish, so count each lap.
export const toGo=d=>Math.max(0,laps<=20?LENGTH-d:STAGE-(((d-LINE)%STAGE)+STAGE)%STAGE)
// The whole circuit, north up, fitted to a box. Returns a function that places
// any distance and offset, for the outline and for the cars on it.
export function circuitPlan(x,y,w,h){
  let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9
  for(let d=0;d<STAGE;d+=20){const p=roadPoint(d);x0=Math.min(x0,p.x);x1=Math.max(x1,p.x);z0=Math.min(z0,p.z);z1=Math.max(z1,p.z)}
  const k=Math.min(w/(x1-x0),h/(z1-z0)),v=new Vector3()
  return (d,l=0)=>{roadPoint(d,l,0,v);return [x+w/2+(v.x-(x0+x1)/2)*k,y+h/2+(v.z-(z0+z1)/2)*k]}
}
