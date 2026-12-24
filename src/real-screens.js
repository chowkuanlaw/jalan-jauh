import * as T from 'three'
import {onCircuit} from './venue.js'
import {clamp,stageAt,sections,toGo} from './route.js'

// Live pictures for the crossover's two screens and the rally car's display.
const face='Bahnschrift,"DIN Alternate","Segoe UI",Arial,sans-serif'
const sheet=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c.getContext('2d',{alpha:false})}
const image=(ctx,name)=>{const t=new T.CanvasTexture(ctx.canvas);t.name=name;t.anisotropy=4;t.colorSpace=T.NoColorSpace;return t}
const say=(c,text,x,y,size,colour,align='center',weight=600)=>{c.font=weight+' '+size+'px '+face;c.textAlign=align;c.fillStyle=colour;c.fillText(text,x,y)}
const unit=imperial=>imperial?.621371192:1
export function readings(s,imperial){
  return {
    speed:Math.round((s.kmh??Math.abs(s.vel||0)*3.6)*unit(imperial)),
    gear:s.gear<0?'R':s.gear?String(s.gear):'N',
    revs:clamp((s.rpm||0)/(s.maxRPM||8000),0,1),
    left:toGo(s.d||0)*.001*unit(imperial),
    name:imperial?'mph':'km/h',far:imperial?'mi':'km'
  }
}
function drawCluster(c,s,imperial,beam){
  const r=readings(s,imperial),W=1024,H=256
  const g=c.createLinearGradient(0,0,0,H);g.addColorStop(0,'#0c1420');g.addColorStop(1,'#04070c')
  c.fillStyle=g;c.fillRect(0,0,W,H)
  c.lineCap='butt'
  // Engine speed runs along the top edge.
  for(let i=0;i<48;i++){
    const on=i/48<r.revs,hot=i>=41
    c.fillStyle=on?(hot?'#ff5136':'#7cc8ff'):hot?'#4a1c18':'#1d2b3a'
    c.fillRect(40+i*19.7,22,14,on?26:14)
  }
  say(c,String(r.speed),W/2,184,138,'#f4f8fb');say(c,r.name,W/2,228,32,'#8fa6b8')
  say(c,r.gear,210,186,120,s.gear<0?'#ff9b52':'#7cc8ff');say(c,s.manual?'Manual':'Auto',210,228,30,'#8fa6b8')
  say(c,r.left.toFixed(1)+' '+r.far,W-200,152,58,'#f4f8fb');say(c,onCircuit?s.competing||s.racing?'to the flag':'to the line':'to the lighthouse',W-200,196,29,'#8fa6b8')
  if(beam)say(c,'Lights on',W-200,232,25,'#66dc97')
  else if(s.brake>.05)say(c,'Brake',W-200,232,25,'#ff7a5c')
}
function drawCentre(c,s,imperial,map){
  const r=readings(s,imperial),W=896,H=512,bar=64
  c.fillStyle='#0a1018';c.fillRect(0,0,W,H)
  if(map)c.drawImage(map,0,bar,W,H-bar)
  c.fillStyle='#111c28';c.fillRect(0,0,W,bar)
  const now=new Date(),clock=String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0')
  say(c,clock,28,43,32,'#f4f8fb','left')
  say(c,sections[stageAt(s.d||0)]?.name??'Laluan Senja',W/2,43,30,'#cfe0ec')
  say(c,(s.rain>.05?'Rain  ':'')+(s.rain>.05?'25':'31')+'°C',W-28,43,30,'#cfe0ec','right')
}
function drawRally(c,s,imperial){
  const r=readings(s,imperial),W=512,H=368
  c.fillStyle='#080b10';c.fillRect(0,0,W,H)
  // The rim hides the upper part of this display from the driver's seat, so
  // gear, speed and shift lights sit low down.
  say(c,Math.round(s.rpm||0)+' rpm',28,60,38,'#93a4a4','left');say(c,r.left.toFixed(1)+' '+r.far,W-28,60,38,'#93a4a4','right')
  c.fillStyle='#18212a';c.fillRect(20,92,W-40,4)
  say(c,r.gear,104,296,150,s.gear<0?'#ff9b52':'#ffd23e',undefined,700)
  say(c,String(r.speed),296,296,150,'#f3f6f4',undefined,700);say(c,r.name,448,296,36,'#93a4a4')
  for(let i=0;i<24;i++){
    const on=i/24<r.revs
    c.fillStyle=on?(i>=20?'#ff3f2c':i>=15?'#ffc02e':'#4fe08a'):'#1b2229'
    c.fillRect(20+i*19.8,316,15,38)
  }
}
export function makeScreens(){
  if(typeof document==='undefined')return {cluster:null,centre:null,rally:null,update(){}}
  const a=sheet(1024,256),b=sheet(896,512),d=sheet(512,368)
  const out={cluster:image(a,'Crossover cluster'),centre:image(b,'Crossover centre screen'),rally:image(d,'Rally display')}
  let last=-1,slow=-1,shown=0,gear
  out.update=(s,variant,imperial,beam,map)=>{
    const t=s.time??0,fresh=shown!==variant||t<last
    if(fresh||t-last>=.05||s.gear!==gear){
      if(variant===7){drawCluster(a,s,imperial,beam);out.cluster.needsUpdate=true}
      else{drawRally(d,s,imperial);out.rally.needsUpdate=true}
      last=t;gear=s.gear
    }
    if(variant===7&&(fresh||t<slow||t-slow>=.25)){drawCentre(b,s,imperial,map);out.centre.needsUpdate=true;slow=t}
    shown=variant
  }
  return out
}
