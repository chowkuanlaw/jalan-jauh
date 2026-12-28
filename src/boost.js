// Nitro, slipstream and stunt points. Clean, brave driving fills the bottle:
// slides, near misses, overtakes and following close behind another car.
import {clamp,curve,gapTo} from './route.js'
const {abs,exp,max,min,sin}=Math

export const NITRO_PUSH=6.2      // m/s² at the driven wheels
export const NITRO_TOP=.14       // share of extra top speed
const BURN=1/3.4,START=.5
const DRAFT_NEAR=5,DRAFT_FAR=30
export const COMBO_TIME=3.6,MAX_COMBO=5

export function resetBoost(s){
  Object.assign(s,{nitro:s.mode==='trial'?0:START,nitroOn:0,nitroHeld:false,draft:0,push:0,
    stunts:{score:0,combo:0,chain:0,timer:0,drift:0,driftTime:0,longest:0,near:0,drafted:0,seen:new Map()}})
}
// Time trials stay comparable with old records: no bottle, no tow.
export const boostAllowed=s=>s.mode!=='trial'
export const addNitro=(s,x)=>{s.nitro=clamp(s.nitro+x*(s.build?.bottle??1),0,1)}

// How well this car sits in the hole behind another one, 0 to 1.
export function towBehind(s,list){
  let best=0
  if(s.vel<22)return 0
  for(const t of list){
    if(!t.active||t.finished||t.sign<0||t===s||t.wrecked||t.speed<17)continue
    const gap=gapTo(t.d,s.d)
    if(gap<DRAFT_NEAR||gap>DRAFT_FAR)continue
    const line=1-abs(t.l-s.l)/1.9
    if(line>0)best=max(best,min(1,line*1.5)*(1-.6*(gap-DRAFT_NEAR)/(DRAFT_FAR-DRAFT_NEAR)))
  }
  return best
}
export function stepBoost(s,control,dt){
  if(!boostAllowed(s)){s.nitroOn=s.draft=s.push=0;return}
  const ready=!s.wrecked&&!s.finished&&s.started&&s.gear>0&&control.throttle>.2&&control.brake<.1
  const want=!!control.nitro&&ready&&s.nitro>(s.nitroHeld?0:.04)
  if(want&&!s.nitroHeld)s.event('nitro',1)
  if(!want&&s.nitroHeld)s.event('nitro',0)
  s.nitroHeld=want
  s.nitroOn+=((want?1:0)-s.nitroOn)*(1-exp(-dt*(want?11:6)))
  if(s.nitroOn<.004)s.nitroOn=0
  if(want)s.nitro=max(0,s.nitro-BURN*dt)
  const tow=s.wrecked?0:towBehind(s,s.nearby)
  s.draft+=(tow-s.draft)*(1-exp(-dt*(tow>s.draft?2.4:3.5)))
  if(s.draft<.004)s.draft=0
  if(s.draft>.3){addNitro(s,.055*s.draft*dt);s.stunts.drafted+=dt}
  s.push=NITRO_PUSH*(s.build?.nitro??1)*s.nitroOn+1.5*s.draft
}

function reward(s,kind,points,label,nitro){
  const q=s.stunts
  q.combo=min(MAX_COMBO,q.combo+1)
  q.timer=COMBO_TIME
  q.chain+=points
  addNitro(s,nitro)
  s.event('stunt',{kind,label,points:Math.round(points),combo:q.combo})
}
export function bankStunts(s){
  const q=s.stunts,won=Math.round(q.chain*max(1,q.combo))
  if(won>0){q.score+=won;s.event('bank',won)}
  q.chain=q.combo=q.timer=0
}
function loseStunts(s){
  const q=s.stunts
  if(q.chain>40)s.event('comboLost',Math.round(q.chain*q.combo))
  q.chain=q.combo=q.timer=q.drift=q.driftTime=0
}
export function overtake(s){if(boostAllowed(s))reward(s,'pass',90,'Overtake',.07)}

export function stepStunts(s,dt){
  if(!boostAllowed(s)||!s.started)return
  const q=s.stunts
  if(s.wrecked||s.hitTimer>0&&s.contact?.deltaV>2.2){if(q.chain||q.drift)loseStunts(s);return}
  // A slide: the car points well away from where it is going.
  const angle=abs(s.slide),speed=abs(s.vel)
  if(!s.autopilot&&s.vel>11&&angle>.1&&angle<1.3){
    q.driftTime+=dt
    const gain=min(.6,angle)*speed*9*dt
    q.drift+=gain
    if(q.driftTime>.35)addNitro(s,.13*dt)
  }else if(q.driftTime){
    if(q.driftTime>.45){
      q.longest=max(q.longest,q.driftTime)
      reward(s,'drift',q.drift+30,'Drift',.04)
    }
    q.drift=q.driftTime=0
  }
  // Close shaves: count each car once, as the two draw level.
  for(const t of s.nearby){
    const gap=gapTo(t.d,s.d)
    if(abs(gap)>40)break
    const last=q.seen.get(t)
    q.seen.set(t,gap)
    if(last==null||last*gap>0||abs(gap)>9||!t.active||t.finished)continue
    const side=abs(t.l-s.l),closing=abs(s.vel-t.speed*(t.sign??1))
    if(side<3.05+.9*abs(sin(t.yaw||0))&&closing>9&&s.vel>16&&(t.near??-9)<s.time-4){
      t.near=s.time;q.near++
      const oncoming=t.sign<0
      reward(s,'near',(oncoming?150:80)+closing*2,oncoming?'Oncoming near miss':'Near miss',oncoming?.16:.09)
    }
  }
  if(q.seen.size>40)q.seen.clear()
  if(q.timer>0&&!q.driftTime){q.timer-=dt;if(q.timer<=0)bankStunts(s)}
}
// A Medium rival keeps a bottle of its own, and answers when the player
// uses theirs near by. Hard rivals already pace themselves to the player.
export function rivalBoost(s,t,dt){
  if(t.net||t.finished||t.wrecked){t.nitroOn=t.push=0;return}
  let want=0
  if(t.pack)want=t.packHurry?1:0
  else if(s.race.difficulty===1){
    t.bottle=min(1,(t.bottle??.6)+.02*dt)
    if(s.nitroOn>.6&&abs(gapTo(t.d,s.d))<90&&t.bottle>.35)t.firing=1.6
    t.firing=max(0,(t.firing??0)-dt)
    if(t.firing&&t.bottle>0&&t.throttle>.6&&abs(curve(t.d+30))<.006){want=1;t.bottle-=dt*.3}
  }
  t.nitroOn=(t.nitroOn??0)+(want-(t.nitroOn??0))*(1-exp(-dt*8))
  if(t.nitroOn<.01)t.nitroOn=0
  t.push=t.pack?0:4.4*t.nitroOn
}
