import test from 'node:test'
import assert from 'node:assert/strict'
import {RaceStart,countText,showCount} from '../src/countdown.js'
test('A race counts five, four, three, two, one, Go and starts once',()=>{
  const g=new RaceStart(),seen=[];let starts=0,at=0,t=0
  assert(!g.locked&&g.text==='')
  g.arm();assert(g.locked)
  for(let i=0;i<600;i++){if(g.text!==seen.at(-1))seen.push(g.text);t+=1/60;if(g.tick(1/60)){starts++;at=t}}
  assert.deepEqual(seen,['Ready','5','4','3','2','1','Go',''])
  assert.equal(starts,1);assert(Math.abs(at-6)<.05);assert(!g.locked)
  // A stalled frame cannot swallow a number, and leaving clears it.
  g.arm();g.tick(4);assert(g.left>5.5);g.cancel();assert(!g.locked&&g.text===''&&!g.tick(.1))
})
test('Numbers show once each with a sound',()=>{
  const cues=[],flag={textContent:'',hidden:true,offsetWidth:1,className:'',classList:{add(){}}}
  for(const left of [6,5.5,5,4.9,.4,-.2,-.5,-2])showCount(flag,countText(left),{cue:c=>cues.push(c)})
  assert.deepEqual(cues,['tap','tap','tap','confirm']);assert(flag.hidden)
})
