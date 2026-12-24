import * as T from 'three'
import {onCircuit} from './venue.js'
import {laps,stageAt,timeStr} from './route.js'

// The display and shift lights on a Grand Prix car's steering wheel.
const W=512,H=300,face='Bahnschrift,"DIN Alternate","Segoe UI",Arial,sans-serif'
export function wheelScreen(helm,z){
  if(typeof document==='undefined')return null
  const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H
  const c=canvas.getContext('2d',{alpha:false}),map=new T.CanvasTexture(canvas)
  map.colorSpace=T.NoColorSpace;map.anisotropy=4;map.name='Wheel display'
  const plane=new T.Mesh(new T.PlaneGeometry(.104,.061),new T.ShaderMaterial({uniforms:{map:{value:map}},
    vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 st;uniform sampler2D map;void main(){gl_FragColor=vec4(texture2D(map,st).rgb*.95+.012,1.);}'}))
  plane.position.set(0,.022,z+.003);plane.name='Wheel display'
  helm.add(plane)
  const say=(text,x,y,size,ink,align='center',weight=600)=>{c.font=weight+' '+size+'px '+face;c.textAlign=align;c.fillStyle=ink;c.fillText(text,x,y)}
  let shown=''
  return {draw(s,imperial){
    const k=imperial?.621371192:1,speed=Math.round(Math.abs(s.vel||0)*3.6*k),gear=s.gear<0?'R':String(s.gear||'N')
    const revs=Math.min(1,(s.rpm||0)/(s.maxRPM||12000)),lit=Math.max(0,Math.round((revs-.55)/.42*15))
    const lap=onCircuit?s.mode==='drive'?'Lap '+(stageAt(s.d)+1):'Lap '+(stageAt(s.d)+1)+'/'+laps:''
    const clock=timeStr(Math.max(0,(s.timing||0)-(onCircuit?s.lastGate||0:0))).slice(0,-2),place=s.race?'P'+s.race.place:''
    const key=[speed,gear,lit,lap,clock,place].join()
    if(key===shown)return
    shown=key
    c.fillStyle='#05080c';c.fillRect(0,0,W,H)
    for(let i=0;i<15;i++){
      const on=i<lit
      c.fillStyle=on?i<5?'#36d86b':i<10?'#ff3a2c':'#4f8dff':'#1a2028'
      c.beginPath();c.arc(30+i*32.3,24,11,0,Math.PI*2);c.fill()
    }
    say(gear,W/2,206,170,revs>.95?'#ff5a4a':'#ffd23e','center',700)
    say(String(speed),92,146,74,'#f4f8fb');say(imperial?'mph':'km/h',92,182,28,'#93a4b0')
    say(place||lap,W-92,146,place?74:44,'#f4f8fb');say(place?lap:'',W-92,182,28,'#93a4b0')
    c.fillStyle='#16202b';c.fillRect(0,232,W,H-232)
    say(clock,W/2,282,46,'#dfe9f0')
    map.needsUpdate=true
  }}
}
