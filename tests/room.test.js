import test from 'node:test'
import assert from 'node:assert/strict'
import {Drive,TICK} from '../src/drive.js'
import {NetCar,frameOf,readFrame,readDriver,cleanName} from '../src/net-car.js'
import {raceAfterFinish,raceOver,CLOSING} from '../src/race.js'
import {Room,roomCode} from '../src/room.js'
import {LENGTH} from '../src/route.js'

const row=(id,o={})=>({id,n:id,g:0,p:0,d:[0,0,0],...o})
function room(grid){
  const s=new Drive()
  s.roomGrid=grid
  s.reset(0,'race')
  s.roomGrid=null
  s.started=true
  return s
}
test('A room grid gives every driver one place, with computer cars only on the host',()=>{
  const s=room([row('ai0',{ai:true,drive:true}),row('me',{me:true}),row('b',{g:3,p:2})])
  assert.equal(s.race.total,3)
  assert.equal(s.d,35)
  assert.equal(s.l,1.67)
  assert.equal(s.traffic.length,2)
  assert(!s.traffic[0].net&&s.traffic[1].net)
  assert.equal(s.traffic[1].variant,6)
  assert.equal(new Set(s.race.order.map(r=>r.grid)).size,3)
})
test('Another car follows the positions its owner sends and never finishes on a guess',()=>{
  const a=room([row('me',{me:true}),row('b')]),b=room([row('a'),row('me',{me:true})])
  const far=a.traffic[0]
  let now=1e6
  for(let i=0;i<120*20;i++){
    b.tick({throttle:1,turn:0,brake:0,hand:0},TICK)
    a.tick({throttle:0,turn:0,brake:1,hand:0},TICK)
    now+=TICK*1000
    if(i%17===0)assert(far.receive(frameOf(b,now),now+45))
  }
  assert(b.d>60)
  assert(Math.abs(far.d-b.d)<3,'Lagged by '+(far.d-b.d))
  assert(Math.abs(far.l-b.l)<.6)
  assert.equal(a.race.place,2)
  far.receive(frameOf({...b,d:LENGTH,ride:null},now+=200),now)
  a.tick({throttle:0,turn:0,brake:1,hand:0},TICK)
  assert.equal(a.race.order[0].finishTime,null)
})
test('Old, broken and out-of-range positions are refused',()=>{
  const s=room([row('me',{me:true}),row('b')]),t=s.traffic[0],good=frameOf(s,5000)
  assert(readFrame(good))
  assert(t.receive(good,5000))
  assert(!t.receive(good,5000))
  for(const [i,v] of [[1,-4],[1,LENGTH+1],[2,40],[3,900],[5,9],[12,99],[13,1.5],[14,2],[6,NaN],[7,'1']]){
    const bad=[...good];bad[i]=v
    assert.equal(readFrame(bad),null,'Accepted field '+i)
  }
  assert.equal(readFrame(good.slice(1)),null)
  assert.equal(readDriver({id:'<b>',n:'x'}),null)
  assert.deepEqual(readDriver({id:'ab1',n:'<i>Ali</i>',g:99,p:-1}),{id:'ab1',n:'iAlii',g:0,p:0,d:[0,0,0]})
  assert.equal(cleanName('  Aisyah binti Ahmad Zaki '),'Aisyah binti A')
})
test('The race carries on for the others after this player finishes',()=>{
  const s=room([row('ai0',{ai:true,drive:true}),row('me',{me:true})])
  s.d=LENGTH-3;s.vel=40;s.sector=5
  s.traffic[0].d=LENGTH-60;s.traffic[0].vel=30
  s.race.elapsed=300
  for(let i=0;i<200&&!s.finished;i++)s.tick({throttle:1,turn:0,brake:0,hand:0},TICK)
  assert(s.finished)
  const mine=s.race.player.finishTime
  for(let i=0;i<1200;i++)raceAfterFinish(s,TICK)
  assert.equal(s.race.player.finishTime,mine)
  assert.equal(s.runTime,mine)
  assert(s.traffic[0].finishTime>mine)
})
test('A room race closes two minutes after the winner, but takes a late message',()=>{
  const s=room([row('ai0',{ai:true,drive:true}),row('b'),row('me',{me:true})]),[ai,b]=s.traffic,r=s.race
  const pick=t=>r.order.find(o=>o.car===t)
  pick(ai).finishTime=ai.finishTime=300;ai.finished=true
  r.elapsed=300+CLOSING-.05
  s.tick({throttle:0,turn:0,brake:1,hand:0},TICK)
  assert(!s.finished&&!r.player.out)
  for(let i=0;i<20;i++)s.tick({throttle:0,turn:0,brake:1,hand:0},TICK)
  assert(s.finished&&r.player.out)
  assert.equal(r.player.finishTime,null)
  assert(!pick(b).out&&!raceOver(s))
  for(let i=0;i<600;i++)raceAfterFinish(s,TICK)
  assert(pick(b).out&&raceOver(s))
  assert.equal(r.order[0].car,ai)
})
test('Room codes survive spaces, case and a pasted link',()=>{
  assert.equal(roomCode(' ab 2de '),'AB2DE')
  assert.equal(roomCode('https://jalan-jauh.vercel.app/play?room=UMJ7V'),'UMJ7V')
  for(const bad of ['','ABC','AB1DE','AB0DE'])assert.equal(roomCode(bad),'')
})
test('Voice signals only connect drivers who are on the call',async()=>{
  const {Voice,caller,micError}=await import('../src/voice.js')
  assert(caller('a','b')&&!caller('b','a'))
  assert.match(micError('NotAllowedError',true),/iPhone/)
  const calls=[],v=new Voice({id:'a',peers:new Map([['b',{v:true}],['c',{v:false}],['0',{v:true}]])})
  v.call=id=>calls.push(id)
  v.sync();assert.deepEqual(calls,[])
  v.on=true;v.sync();assert.deepEqual(calls,['b'])
  // A message for somebody else, or a broken one, changes nothing.
  await v.signal({id:'b',to:'z',s:'x',k:'o',d:{type:'offer'}})
  await v.signal({id:'b',to:'a',s:'x',k:'o',d:null})
  assert.equal(v.lines.size,0)
  for(let i=0;i<60;i++)await v.signal({id:'b',to:'a',s:'x',k:'i',d:{candidate:''}})
  assert.equal(v.early.get('b').length,40)
})

test('the host can cycle through all three computer paces and guests receive Hard',async()=>{
  const app={audio:{cue(){}},applyPrefs(){}}
  const host=new Room(app,true),guest=new Room(app,true)
  host.code='ABCDE'
  host.host=true
  host.announce=()=>guest.adopt(host.setup)
  for(const expected of [1,2,0]){
    await host.act('difficulty')
    assert.equal(host.setup.difficulty,expected)
    assert.equal(guest.setup.difficulty,expected)
  }
  guest.adopt({difficulty:3})
  assert.equal(guest.setup.difficulty,0)
})
