import test from 'node:test'
import assert from 'node:assert/strict'
globalThis.__venue='kota'
const r=await import('../src/route.js')
const {Drive,TICK}=await import('../src/drive.js')
const {circuitPlan,circuitSteer}=await import('../src/circuit-plan.js')

test('the city loop closes on itself and keeps its width',()=>{
  assert.ok(r.roadPoint(0).distanceTo(r.roadPoint(r.STAGE))<.05)
  assert.ok(Math.abs(r.heading(r.STAGE)-r.heading(0)-Math.PI*2)<1e-6)
  for(let d=0;d<r.STAGE;d+=5){
    assert.ok(Math.abs(r.roadPoint(d).distanceTo(r.roadPoint(d+1))-1)<.02)
    assert.ok(r.halfWidth(d,1)>7&&r.wallAt(d,1)>r.halfWidth(d,1)+1)
    assert.ok(Math.abs(r.racingLine(d))<r.halfWidth(d,1))
  }
})
test('traffic fills the lanes in every mode but the time trial',()=>{
  const s=new Drive();s.weather=0
  s.reset(300,'drive');assert.ok(s.civils.length>8)
  s.reset(300,'chase');assert.ok(s.civils.length>8&&s.police)
  s.reset(0,'race');assert.ok(s.civils.length>2&&s.civils.every(t=>t.d>250))
  s.trafficEnabled=false
  s.reset(0,'trial');assert.equal(s.civils,null)
})
test('six cars race a lap through the traffic and finish',()=>{
  const s=new Drive();s.weather=0;s.laps=1;s.difficulty=1;s.dice=r.random(4);s.reset(0,'race')
  Object.defineProperty(s,'speed',{get(){return this.vel}})
  Object.assign(s,{driver:{grip:7.2,brake:5.3,phase:2},commit:0,passSide:1,side:1})
  let next=0
  while(!s.finished&&s.time<300){
    if(s.time>=next){circuitPlan(s,s);next=s.time+.06}
    const e=s.targetSpeed-s.vel
    s.tick({turn:circuitSteer(s),throttle:Math.max(.02,Math.min(1,.24+e*.36)),brake:Math.max(0,Math.min(.9,-e*.17)),hand:0})
    assert.ok(Number.isFinite(s.d+s.l+s.vel))
  }
  assert.ok(s.finished&&s.runTime>120&&s.runTime<240,s.runTime)
  assert.ok(s.traffic.every(t=>t.d>.8*r.STAGE))
})
test('the ground never rises over the road or its walls',async()=>{
  const {MeshBasicMaterial}=await import('three')
  const {Site,land}=await import('../src/circuit-world.js')
  const ground=land(new MeshBasicMaterial(),new Site())
  for(let d=0;d<r.STAGE;d+=4)for(const k of [-1,-.5,0,.5,1]){
    const p=r.roadPoint(d,k*r.wallAt(d,Math.sign(k)||1))
    assert.ok(ground.height(p.x,p.z)<p.y-.15,'buried at '+d)
  }
})
