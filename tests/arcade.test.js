import test from 'node:test'
import assert from 'node:assert/strict'
import {Drive,TICK} from '../src/drive.js'
import {FINISH,ORIGIN,sprints} from '../src/route.js'
import {towBehind} from '../src/boost.js'
import {chasePay} from '../src/police.js'
import {MAX_LEVEL,Wallet,buildOf,challengeOf,challenges,partPrice,priceOf,racePrize,starters} from '../src/economy.js'

const go={throttle:1,brake:0,turn:0,hand:0}
function drive(mode='drive',d=400){
  const events=[],s=new Drive((kind,data)=>events.push([kind,data]))
  s.weather=0;s.trafficEnabled=false;s.seed=3
  s.reset(d,mode)
  return {s,events}
}
const run=(s,seconds,input)=>{for(let i=0;i<Math.round(seconds/TICK);i++)s.tick(input)}
const hold=s=>({...go,turn:Math.max(-1,Math.min(1,(-1.86-s.l)*.466-s.lat*.108))})

test('nitro pushes harder, empties the bottle and stays out of time trials',()=>{
  const speed=nitro=>{const {s}=drive();s.vel=35;s.started=true;s.nitro=1;for(let i=0;i<360;i++){s.tick({...go,nitro});Object.assign(s,{d:430,l:0,yaw:0,sideVel:0,rot:0})}return [s.vel,s.nitro]}
  const [plain,full]=speed(0),[fast,left]=speed(1)
  assert.ok(fast>plain+5,fast+' against '+plain);assert.equal(full,1);assert.ok(left<.2)
  const {s}=drive('trial',0)
  run(s,2,{...go,nitro:1})
  assert.equal(s.nitro,0);assert.equal(s.nitroOn,0);assert.equal(s.push,0)
})
test('the tow only works close behind a car in the same line',()=>{
  const s={d:100,l:0,vel:40},car=(d,l)=>[{d,l,active:true,sign:1,speed:40}]
  assert.ok(towBehind(s,car(112,0))>.7)
  for(const [d,l] of [[112,2.2],[90,0],[150,0]])assert.equal(towBehind(s,car(d,l)),0)
  assert.equal(towBehind({...s,vel:10},car(112,0)),0)
})
test('a handbrake slide scores, and the combo pays out once it settles',()=>{
  const {s,events}=drive()
  s.vel=26;s.started=true
  for(let i=0;i<120*7;i++){const t=i*TICK;s.tick({...go,throttle:.6,turn:t<.9?1:t<1.8?-.4:hold(s).turn,hand:t>.15&&t<.8?1:0});if(t<2)s.l=0}
  assert.ok(events.some(([k,e])=>k==='stunt'&&e.kind==='drift'))
  assert.ok(events.some(([k,n])=>k==='bank'&&n>0));assert.ok(s.stunts.score>0)
})
test('sprints start on their own grid and end at their own line',()=>{
  const {s}=drive()
  s.sprint=2;s.reset(0,'race')
  assert.equal(ORIGIN,sprints[2].from);assert.equal(s.d,8000);assert.equal(FINISH,12000)
  assert.ok(s.traffic.every(t=>t.d>=8000&&t.d<=8035))
  s.tick({throttle:.1})
  Object.assign(s,{d:11999.8,vel:40})
  s.updateTraffic(0);s.tick(go)
  assert.ok(s.finished);assert.equal(s.race.place,1)
  s.reset(0,'drive');assert.equal(FINISH,24000)
})
test('the police come, arrest a parked car and pay out an escape',()=>{
  const {s,events}=drive('chase',3000)
  s.tick(go)
  for(let i=0;i<120*60&&!s.finished;i++)s.tick({throttle:0,brake:.4,turn:0,hand:1})
  assert.equal(s.police.result,'busted')
  assert.deepEqual(events.filter(e=>e[0]==='chaseEnd'),[['chaseEnd','busted']])
  const free=drive('chase',3000).s
  free.tick(go)
  Object.assign(free,{vel:30,runTime:50});Object.assign(free.police,{sent:1,met:true,next:99,block:99,escape:.999})
  for(let i=0;i<30&&!free.finished;i++)free.tick(hold(free))
  assert.equal(free.police.result,'escaped')
  assert.ok(chasePay(free.police)>chasePay({...free.police,result:'busted'}))
})
test('cars and parts cost what they should, and only once',()=>{
  const w=new Wallet(true)
  w.offline=false;w.save=()=>{}
  assert.ok(starters.every(i=>w.owns(i))&&!w.owns(1)&&!w.buyCar(1))
  w.earn(priceOf(1)+100)
  assert.ok(w.buyCar(1)&&w.owns(1)&&!w.buyCar(1));assert.equal(w.ringgit,100)
  assert.equal(w.buyPart(1,0),false)
  w.earn(1e6)
  for(let i=0;i<MAX_LEVEL;i++){const before=w.ringgit,cost=partPrice(1,i);assert.ok(w.buyPart(1,0));assert.equal(before-w.ringgit,cost)}
  assert.equal(w.buyPart(1,0),false)
  assert.equal(buildOf(0,[0,0,0,0]),null)
  assert.ok(buildOf(1,w.levels[1]).car.power>702)
  assert.ok(racePrize(1,2,24000)>racePrize(1,0,24000)&&racePrize(1,1,4000)>racePrize(4,1,4000));assert.equal(racePrize(6,2,24000,true),0)
})
test('the daily challenge is the same all day and pays once',()=>{
  assert.equal(challengeOf('2026-12-28'),challengeOf('2026-12-28'))
  const w=new Wallet(true)
  const c=w.challenge
  assert.ok(challenges.includes(c))
  assert.equal(w.progress(c.id,c.goal),5000);assert.equal(w.progress(c.id,c.goal),0);assert.equal(w.ringgit,5000)
})
