import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'fs'
import {gunzipSync} from 'zlib'
import {Vector3} from 'three'
import {unpackCabin,makePane,takeWipers,glassPoint,realCabins} from '../src/real-cabin.js'
import {readings} from '../src/real-screens.js'
import {unpackCockpits} from '../src/cockpit.js'
import {garageCars,modelOf} from '../src/motor.js'

const inflate=path=>{const z=gunzipSync(readFileSync(path));return z.buffer.slice(z.byteOffset,z.byteOffset+z.length)}
test('The crossover and the rally hatchback have cabins of their own',()=>{
  assert.deepEqual(garageCars.map((_,i)=>modelOf(i)).filter(v=>realCabins.has(v)),[7,8])
})
for(const variant of realCabins)test('Cabin '+variant+' is right-hand drive with a wheel, live screen, mirrors and glass in place',()=>{
  const c=unpackCabin(inflate('public/models/cabin-'+variant+'.bin'))
  assert(c.x>.3&&c.x<.45,'wheel on the right')
  assert(Math.abs(c.eyeX-c.x)<.03,'driver sits behind the wheel')
  assert(c.eyeZ-c.z>.35&&c.eyeZ-c.z<.7&&c.eyeY-c.y>.15&&c.eyeY-c.y<.32)
  assert(c.radius>.16&&c.radius<.2)
  const look=c.cabin.attributes.look,p=c.cabin.attributes.position,screens=[],mirrors=[]
  for(let i=0;i<look.count;i++){if(look.getX(i)===2)screens.push(i);if(look.getX(i)===4)mirrors.push(i)}
  assert(screens.length>=4&&screens.every(i=>p.getX(i)>.2&&p.getZ(i)<c.z),'display ahead of the driver')
  assert(mirrors.some(i=>p.getX(i)>.7)&&mirrors.some(i=>p.getX(i)<-.7),'both door mirrors')
  const w=c.wheel.attributes.position
  for(let i=0;i<w.count;i++)assert(Math.hypot(w.getX(i),w.getY(i))<c.radius+.025)
  // Every index stays inside its mesh.
  for(const g of [c.cabin,c.wheel]){let top=0;for(const i of g.index.array)if(i>top)top=i;assert(top<g.attributes.position.count)}
  assert(c.cabin.index.count/3<115000)
  // Rising glass that leans back towards the driver.
  const low=glassPoint(c,0,0),high=glassPoint(c,0,1,new Vector3())
  assert(high.y>low.y+.35&&high.z>low.z+.5&&high.y>c.eyeY&&low.y<c.eyeY)
  const pane=makePane(c);assert([...pane.attributes.position.array].every(Number.isFinite))
})
test('The dashboard stays whole behind a turned wheel',()=>{
  // Cast from the driver's eye past the hub of the crossover's wheel.
  const c=unpackCabin(inflate('public/models/cabin-7.bin')),p=c.cabin.attributes.position.array,index=c.cabin.index.array
  let open=0
  for(let k=0;k<40;k++){
    const a=k/40*Math.PI*2,r=c.radius*(.35+.4*(k%3)/2),d=[c.x+Math.cos(a)*r-c.eyeX,c.y+Math.sin(a)*r-c.eyeY,c.z-c.eyeZ]
    let hit=false
    for(let i=0;i<index.length&&!hit;i+=3){
      const [A,B,C]=[0,1,2].map(j=>[0,1,2].map(q=>p[index[i+j]*3+q])),e=B.map((v,q)=>v-A[q]),f=C.map((v,q)=>v-A[q])
      const h=[d[1]*f[2]-d[2]*f[1],d[2]*f[0]-d[0]*f[2],d[0]*f[1]-d[1]*f[0]],det=e[0]*h[0]+e[1]*h[1]+e[2]*h[2]
      if(Math.abs(det)<1e-12)continue
      const s=[c.eyeX-A[0],c.eyeY-A[1],c.eyeZ-A[2]],u=(s[0]*h[0]+s[1]*h[1]+s[2]*h[2])/det
      if(u<0||u>1)continue
      const q=[s[1]*e[2]-s[2]*e[1],s[2]*e[0]-s[0]*e[2],s[0]*e[1]-s[1]*e[0]],v=(d[0]*q[0]+d[1]*q[1]+d[2]*q[2])/det
      if(v>=0&&u+v<=1&&(f[0]*q[0]+f[1]*q[1]+f[2]*q[2])/det>.05)hit=true
    }
    if(!hit)open++
  }
  assert(open<=1,open+' gaps')
})
test('The wipers come over from the standard cockpit and the screens read the car',()=>{
  const g=takeWipers(unpackCockpits(inflate('public/models/cockpit.bin'))[0].cabin)
  assert(g.index.count>30)
  for(const f of [...g.attributes.finish.array].filter((_,i)=>i%3===0))assert(f>=40&&f<=43)
  assert.deepEqual(readings({vel:20,gear:3,rpm:4000,maxRPM:8000,d:4000},false),{speed:72,gear:'3',revs:.5,left:20,name:'km/h',far:'km'})
  assert.equal(readings({vel:-2,gear:-1},true).gear,'R')
})
