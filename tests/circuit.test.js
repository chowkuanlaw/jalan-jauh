import test from 'node:test'
import assert from 'node:assert/strict'
globalThis.__venue='sepang'
const r=await import('../src/route.js')
const {Drive,TICK}=await import('../src/drive.js')
const {circuitPlan,circuitSteer}=await import('../src/circuit-plan.js')
const {GhostLine,Recorder}=await import('../src/trial.js')

test('the lap closes on itself and is as long as the real one',()=>{
  assert.equal(r.STAGE,5543)
  assert.ok(r.roadPoint(0).distanceTo(r.roadPoint(r.STAGE))<.02)
  assert.ok(Math.abs(r.heading(r.STAGE)-r.heading(0)-Math.PI*2)<1e-6,'one clockwise turn')
  for(let d=0;d<r.STAGE;d+=1){
    assert.ok(Math.abs(r.roadPoint(d).distanceTo(r.roadPoint(d+1))-1)<.02,'metre '+d)
    assert.ok(Math.abs(r.heading(d+1)-r.heading(d))<.09,'kink at '+d)
    assert.ok(r.wallAt(d,1)>r.halfWidth(d,1)+4&&r.wallAt(d,-1)>r.halfWidth(d,-1)+4)
    assert.ok(Math.abs(r.racingLine(d))<r.halfWidth(d,Math.sign(r.racingLine(d))))
  }
})
test('laps set the finish and the lap list',()=>{
  r.setLaps(5)
  assert.equal(r.LENGTH,r.LINE+5*r.STAGE);assert.equal(r.sections.length,5);assert.equal(r.sections[4].name,'Lap 5')
  assert.equal(r.gapTo(3*r.STAGE+10,4),6)
  r.setLaps(3)
})
test('grass is slippery and gravel stops the car',()=>{
  const run=(at,l)=>{
    const s=new Drive();s.weather=3;s.trafficEnabled=false;s.reset(at,'drive')
    s.l=l;s.vel=40;s.started=true
    for(let i=0;i<120;i++){s.tick({throttle:0,brake:0,turn:0,hand:0},TICK);s.l=l}
    return s.vel
  }
  const road=run(300,0),grass=run(300,-(r.halfWidth(300,-1)+3)),gravel=run(690,-(r.halfWidth(690,-1)+11))
  assert.ok(road>grass+.8&&grass>gravel+4,[road,grass,gravel].join())
})
test('Sepang rivals take bends faster at each level in road and Grand Prix cars',()=>{
  for(const formula of [false,true]){
    const speeds=[0,1,2].map(level=>{
      const s=new Drive()
      if(formula)s.select(1,9)
      s.difficulty=level
      s.reset(0,'race')
      const t=s.traffic[0]
      t.d=600
      t.l=r.racingLine(t.d)
      circuitPlan(s,t)
      return t.targetSpeed
    })
    assert.ok(speeds[0]<speeds[1]&&speeds[1]<speeds[2],speeds.join())
  }
})

test('six cars race two clean laps',()=>{
  const s=new Drive();s.weather=3;s.laps=2;s.difficulty=2;s.dice=r.random(2);s.reset(0,'race')
  Object.defineProperty(s,'speed',{get(){return this.vel}})
  Object.assign(s,{driver:{grip:7.2,brake:5.4,phase:2},commit:0,passSide:1,side:1})
  let next=0,off=0
  while(!s.finished&&s.time<500){
    if(s.time>=next){circuitPlan(s,s);next=s.time+.08}
    const need=s.targetSpeed-s.vel
    s.tick({turn:circuitSteer(s),throttle:Math.max(.02,Math.min(1,.2+need*.36)),brake:Math.max(0,Math.min(.9,-need*.17)),hand:0})
    for(const t of s.traffic)if(t.ride.shoulder>.5)off+=TICK
  }
  assert.ok(s.finished);assert.equal(s.sectorTimes.length,2)
  assert.ok(s.sectorTimes.every(t=>t>130&&t<190),s.sectorTimes.join())
  assert.ok(off<4,'seconds on the grass: '+off)
  assert.ok(s.traffic.every(t=>!t.repairs))
  assert.ok(s.race.order.every(row=>row.d>1.8*r.STAGE))
})
test('a time trial can be saved as a ghost, wide of the road too',()=>{
  const s=new Drive();s.reset(0,'trial')
  const rec=new Recorder(s);s.started=true
  for(let i=1;i<=400;i++){s.d=Math.min(r.LENGTH,i*50);s.l=i%2?-20:20;s.runTime=i;if(s.d===r.LENGTH)s.finished=true;rec.tick(s);if(s.finished)break}
  const g=new GhostLine(rec.bytes(0).slice())
  assert.ok(g.duration>300);assert.ok(Math.abs(Math.abs(g.sample(100.02).l)-20)<20.1)
})
test('a Grand Prix car meets five others, and laps much faster',()=>{
  const s=new Drive();s.weather=3;s.laps=1;s.difficulty=1;s.select(1,9);s.reset(0,'race')
  assert.ok(s.traffic.every(t=>t.formula&&t.garage!==9&&t.variant>=9))
  assert.equal(new Set(s.traffic.map(t=>t.garage)).size,5)
  Object.defineProperty(s,'speed',{get(){return this.vel}})
  Object.assign(s,{driver:{grip:7.2,brake:5.4,phase:2},commit:0,passSide:1,side:1})
  let next=0,top=0
  while(!s.finished&&s.time<300){
    if(s.time>=next){circuitPlan(s,s);next=s.time+.08}
    const need=s.targetSpeed-s.vel
    s.tick({turn:circuitSteer(s),throttle:Math.max(.02,Math.min(1,.2+need*.36)),brake:Math.max(0,Math.min(.9,-need*.17)),hand:0})
    top=Math.max(top,s.kmh)
  }
  assert.ok(s.finished&&s.runTime>105&&s.runTime<140,s.runTime);assert.ok(top>290)
})
test('a Grand Prix car can hit the barrier and be repaired',()=>{
  for(const hit of ['wall','tap']){
    const s=new Drive();s.weather=0;s.select(1,12);s.reset(400,'drive');s.started=true;s.vel=70
    if(hit==='tap')s.impact(17,1);else{s.l=5;s.yaw=.5}
    for(let i=0;i<900;i++){
      s.tick({throttle:.5,brake:0,turn:hit==='wall'&&i<60?1:0,hand:0})
      if(s.wrecked&&s.wreckTime>4)s.recover()
      assert.ok([s.d,s.l,s.vel,s.yaw,s.rpm,s.engineDamage].every(Number.isFinite),hit+' '+i)
      assert.ok(Math.abs(s.l)<r.wallAt(s.d,Math.sign(s.l))+.2)
    }
  }
})
