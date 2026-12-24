import {Turntable} from '../src/orbit.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {garageCars,lineup,chassisOf,modelOf,vehicleData,colours} from '../src/motor.js'
import {plateBoxes} from '../src/number-plates.js'
import {Drive} from '../src/drive.js'

const page=readFileSync('index.html','utf8')
globalThis.fetch=async path=>new Response(readFileSync('public/'+String(path).replace(/^(\.\/|\/)/,'')))
test('Every garage car has a chassis, a body, a mirror stand-in, a page entry and photos',()=>{
  assert.equal(garageCars.length,13)
  for(const [i,car] of garageCars.entries()){
    assert(chassisOf(i)<3&&lineup[chassisOf(i)])
    assert(colours[car.tint])
    if(!car.formula)assert.equal(car.power,lineup[chassisOf(i)].power)
    for(const end of ['','-lite'])assert(existsSync('public/models/'+modelOf(i)+end+'.car'))
    assert.match(page,new RegExp('<button type="button" class="numberplate" data-car="'+i+'" data-type="[^"]+" data-tint="'+car.tint+'" aria-pressed="false">'+car.name+'<'))
    for(const photo of ['car-'+i,'home-'+i,'home-'+i+'-tall'])assert(existsSync('public/landing/'+photo+'.webp'),photo)
  }
  assert.equal(new Set(garageCars.map(c=>c.name)).size,13)
  assert(!/proton|geely|coolray|satria|x50|ferrari|mclaren|mercedes|red ?bull|aston|alpine|cadillac|\bf1\b/i.test(garageCars.map(c=>c.make+c.name+c.type).join()))
})
for(const id of [4,5])test(garageCars[id].name+' stands on its wheels with its plates, lamps and glass in place',async()=>{
  for(const lite of [false,true]){
    const d=await vehicleData(modelOf(id),lite)
    const p=d.body.attributes.position,f=d.body.attributes.finish,n=p.count
    assert.equal(d.id,chassisOf(id))
    const tags=new Set(),low=[9,9,9],high=[-9,-9,-9],w=d.wheel.attributes.position
    for(let i=0;i<n;i++){tags.add(f.getX(i));for(let k=0;k<3;k++){low[k]=Math.min(low[k],p.array[3*i+k]);high[k]=Math.max(high[k],p.array[3*i+k])}}
    for(const t of [1,11,21])assert(tags.has(t),'Missing finish '+t)
    let r=0;for(let i=0;i<w.count;i++)r=Math.max(r,Math.hypot(w.getY(i),w.getZ(i)))
    assert(Math.abs(r-d.radius)<.006)
    assert(low[1]>.08&&high[1]<1.72&&high[0]<1.09&&low[0]>-1.09)
    assert(Math.abs(high[0]+low[0])<.04)
    assert(d.front<0&&d.rear>0&&Math.abs(d.rear-d.front-[2.54,2.77,2.49][d.id])<.16)
    assert(d.body.index.count/3<(lite?36000:155000))
    if(d.mapped)assert.equal(d.body.attributes.uv.count,n)
    for(const [lo,hi,z,half] of plateBoxes(d.variant)){
      let found=0
      for(let i=0;i<n;i++)if(f.getX(i)===11&&p.getY(i)>=lo-.002&&p.getY(i)<=hi+.002&&p.getZ(i)*Math.sign(z)>Math.abs(z)&&Math.abs(p.getX(i))<=half+.005)found++
      assert(found>=4,'No plate at '+z)
    }
  }
})
test('The rally car is square, and its shell matches its own doors, bonnet and bumpers',async()=>{
  const d=await vehicleData(8),p=d.body.attributes.position,f=d.body.attributes.finish
  // Half width of the bodywork on each side, slice by slice along the car.
  for(let z=-1.6;z<1.7;z+=.4){
    const side=[0,0]
    for(let i=0;i<p.count;i++)if(f.getX(i)===23&&Math.abs(p.getZ(i)-z)<.2&&p.getY(i)>.3&&p.getY(i)<.9){const x=p.getX(i);side[x>0?1:0]=Math.max(side[x>0?1:0],Math.abs(x))}
    assert(Math.abs(side[0]-side[1])<.02,'Crooked by '+(side[0]-side[1]).toFixed(3)+' at '+z.toFixed(1))
  }
})
test('A garage car keeps the handling of its chassis',()=>{
  for(const [i] of garageCars.entries()){
    const s=new Drive();s.select(chassisOf(i),i);s.reset(0,'drive')
    assert.equal(s.garage,i);assert.equal(s.carId,chassisOf(i))
  }
})

test('The garage car turns by itself, waits while it is held and spins in after a swap',()=>{
  const table=new Turntable(),orbit={garage:true,azimuth:.759}
  assert.equal(table.tick({azimuth:0},.1),false,'only garage views turn')
  table.hold(1)
  assert.equal(table.tick(orbit,.05),false)
  assert.equal(orbit.azimuth,.759)
  const run=seconds=>{const from=orbit.azimuth;let turned=0,last=from;for(let t=0;t<seconds;t+=.02){table.tick(orbit,.02);turned+=(orbit.azimuth-last+Math.PI*2)%(Math.PI*2);last=orbit.azimuth}return turned}
  run(4)
  const steady=run(1);assert(steady>.25&&steady<.32,steady)
  table.enter();assert(run(1)>.9)
  run(5);assert(run(1)<.32)
  table.hold();assert.equal(run(2),0);assert(run(3)>0)
  // A stalled frame must not throw the car round.
  const before=orbit.azimuth;table.tick(orbit,9);assert(Math.abs(orbit.azimuth-before)<.1)
})
test('The Grand Prix cars carry their own wheel, driver, hubs and performance',async()=>{
  const cars=garageCars.map((c,i)=>[i,c]).filter(([,c])=>c.formula)
  assert.equal(cars.length,7)
  for(const [i,car] of cars)for(const lite of [false,true]){
    const d=await vehicleData(modelOf(i),lite),p=d.body.attributes.position.array
    let low=9,high=-9,nose=9,tail=-9,wide=0
    for(let k=0;k<p.length;k+=3){wide=Math.max(wide,Math.abs(p[k]));low=Math.min(low,p[k+1]);high=Math.max(high,p[k+1]);nose=Math.min(nose,p[k+2]);tail=Math.max(tail,p[k+2])}
    assert(nose>-3.01&&nose<-2.8&&tail>2.2&&tail<2.6,car.name+' '+nose+' '+tail)
    assert(wide<1.02&&low>-.02&&high<1.3,car.name)
    assert(Math.abs(d.front+d.rear)<.01&&d.rear-d.front>3.2&&d.rear-d.front<3.6)
    assert(d.slim>.8&&d.slim<.95&&d.helm.index.count>300&&d.driver.index.count>300)
    assert(d.body.index.count/3<(lite?36000:125000))
  }
  const s=new Drive();s.select(1,6);s.reset(0,'drive')
  assert(s.formula&&s.car.power===1000&&s.maxRPM===12000)
  s.select(1,3);assert(!s.formula&&s.car.power===702)
})
