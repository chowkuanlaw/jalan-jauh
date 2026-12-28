import {variantAt,localTint} from './fleet.js'
import {onCircuit,onCity} from './venue.js'
import {resetPolice,stepPolice} from './police.js'
import {circuitPace} from './circuit-plan.js'
import {overtake} from './boost.js'
import {resetRace,stepRace} from './race.js'
import {paint} from './motor.js'
import {setup,damp} from './chassis.js'
import {barrierContact,vehicleContact} from './contact.js'
import {LENGTH,gapTo,curve,heading,random,clamp,ranges,towns} from './route.js'

const {sin,cos,min,max,abs,sqrt,atan2,hypot}=Math
const ahead=984,behind=660
const MIN_LANE=-1.866 // Malaysia drives on the left

function createCar(rng,d,dir){
  const id=Math.floor(rng()*3)
  const speed=15.71+rng()*7.45
  const variant=variantAt(id,d,dir)
  return {
    id,variant,d,sign:dir,l:-dir*(1.93+rng()*.164),speed,tint:localTint(id,variant,Math.floor(rng()*8)),
    desired:speed,travel:0,brake:0,coast:0,phase:rng()*6.28,delay:0,passed:false,active:true,
    wrecked:false,sideVel:0,yaw:0,rot:dir*speed*curve(d),steer:0,roll:0,pitch:0,
    engineDamage:0,tyreDamage:[0,0,0,0],
    throttle:.16,targetSpeed:speed,targetLane:-2.021*dir
  }
}
function spacing(rng,dir){return dir===1?334+rng()*235:460+rng()*313}
function stream(s,start){
  const rng=s.trafficRandom=random(4631+Math.floor(start/40))
  const list=s.traffic=[]
  for(const [dir,first] of [[1,68],[-1,306]]){
    let d=start+first
    while(d<min(LENGTH+34,start+ahead)){
      list.push(createCar(rng,d,dir))
      d+=spacing(rng,dir)
    }
    if(start>426)list.push(createCar(rng,start-(dir===1?312:251),dir))
  }
  s.nextNorth=spacing(rng,1)
  s.nextSouth=spacing(rng,-1)
  s.nextTrafficPlan=0
}
// ---- the city: four lanes one way, slower cars to thread between
const lanes=[-5.2,-1.75,1.75,5.2]
const cityTraffic=s=>onCity&&!s.pair&&!s.race?.room&&(s.competing||s.mode==='chase'||s.trafficEnabled&&!s.racing)
function cityCar(rng,d){
  const t=createCar(rng,d,1),i=Math.floor(rng()*4)
  Object.assign(t,{lane:i,l:lanes[i],targetLane:lanes[i],speed:15+rng()*8+i*.9,change:4+rng()*14})
  t.desired=t.speed
  return t
}
function resetCity(s,start){
  s.civils=null
  if(!cityTraffic(s))return
  const rng=s.trafficRandom=random(977+Math.floor(start/40))
  s.civils=[]
  s.cityGap=s.competing?105:52
  for(let d=start+(s.competing?320:70);d<start+ahead;d+=s.cityGap*(.5+rng()))s.civils.push(cityCar(rng,d))
  s.nextCity=0
}
function planCity(s){
  const list=s.civils
  let far=-1e9
  for(let i=list.length-1;i>=0;i--){
    const t=list[i],gap=t.d-s.d
    // In a race the road behind clears, so rivals can always come back.
    if(!t.active||gap>ahead+90||gap<(s.competing?-34:-240)){t.active=false;list.splice(i,1)}
    else far=max(far,gap)
  }
  if(far<ahead-s.cityGap&&s.d+ahead<LENGTH-(s.competing?900:20))list.push(cityCar(s.trafficRandom,s.d+ahead-s.cityGap*s.trafficRandom()*.4))
  const others=[...list,...(s.competing?s.traffic:s.police?.cops??[]),s]
  for(const t of list){
    if(t.wrecked)continue
    let target=min(t.desired,sqrt(6.2/max(.001,abs(curve(t.d+20)))))
    let clear=true
    t.change-=.1
    const next=t.lane+(t.phase>3.14?1:-1)
    for(const b of others){
      if(b===t||b.active===false)continue
      const gap=gapTo(b.d,t.d),v=b.vel??b.speed
      if(gap>0&&gap<60&&abs(b.l-t.l)<2.2)target=min(target,follow(gap,t.speed,v))
      if(lanes[next]!=null&&abs(b.l-lanes[next])<2.4&&gap> -34&&gap<26)clear=false
    }
    if(t.change<0){
      t.change=8+t.phase*2;t.phase=(t.phase+2.3)%6.28
      if(lanes[next]!=null&&clear)t.lane=next
    }
    t.targetSpeed=target
    t.targetLane=lanes[t.lane]+.12*sin(t.phase+t.d*.02)
  }
}
function stepCity(s,dt){
  if(!s.civils)return
  if(dt===0||s.time>=s.nextCity){s.nextCity=s.time+.1;planCity(s)}
  for(const t of s.civils){
    if(!t.active)continue
    if(dt&&(s.started||!s.competing))moveCar(t,dt)
    if(abs(t.d-s.d)>462)continue
    if(dt&&s.competing)for(const b of s.traffic)if(!b.finished&&abs(gapTo(b.d,t.d))<5.5)vehicleContact(b,t,false)
    if(!t.railPaint&&abs(t.l)>5.6)t.railPaint=paint(t.tint).toArray()
    barrierContact(t,false,s.rails)
    if(!s.competing)s.nearby.push(t)
    const gap=t.d-s.d
    if(!t.passed&&gap<0&&gap>-1.9&&s.vel>t.speed&&s.started&&abs(s.l-t.l)>1.881){
      t.passed=true;s.passes++;s.event('pass',abs(s.l-t.l));overtake(s)
    }
  }
}
export function resetTraffic(s,start){
  s.race=null
  resetPolice(s)
  if(s.competing)resetRace(s)
  else if(s.pair||onCircuit){s.traffic=[];s.streaming=false}
  else stream(s,start)
  s.nearby=[]
  resetCity(s,start)
  s.nextPlan=0
  s.cruiseTarget=0
  s.cruiseLane=MIN_LANE
  s.passing=null
}

// Maintain moving streams outside the camera and minimap. Spacing follows
// the last active car so queues stay clear beyond the draw distance.
function maintain(s){
  const list=s.traffic, rng=s.trafficRandom
  let north=-Infinity,south=-Infinity,tail=Infinity
  for(let i=list.length-1;i>=0;i--){
    const t=list[i],gap=t.d-s.d
    if(!t.active||gap>ahead+45||gap< -behind){
      t.active=false
      list.splice(i,1)
    }else if(t.sign===1){
      north=max(north,gap)
      tail=min(tail,gap)
    }else south=max(south,gap)
  }
  if(s.d+ahead<LENGTH+34){
    if(north<ahead-s.nextNorth){
      list.push(createCar(rng,s.d+ahead,1))
      s.nextNorth=spacing(rng,1)
    }
    if(south<ahead-s.nextSouth){
      list.push(createCar(rng,s.d+ahead,-1))
      s.nextSouth=spacing(rng,-1)
    }
  }
  // Trailing cars never materialize on the starting grid or feed an
  // indefinitely growing queue if the player parks in the driving lane.
  if(tail> -137&&s.d>behind&&s.vel>2&&s.d<LENGTH-70){
    list.push(createCar(rng,s.d-behind+29,1))
  }
}

function speedForRoute(d,start,step,end,grip,ceiling){
  let target=ceiling
  for(let i=start;i<=end;i+=step){
    const k=abs(curve(d+i))
    if(k>.0011)target=min(target,sqrt(grip/k+max(0,i-18)*9.94))
  }
  return target
}
function follow(gap,speed,leaderSpeed){
  const safe=7.6+max(0,speed)*.72
  const stop=sqrt(max(0,(gap-5.62)*13.2+max(0,leaderSpeed)**2))
  return min(max(0,leaderSpeed+(gap-safe)*.584),stop)
}
// Drivers plan ten times per second. Kinematics and contact impulses
// still run at full simulation frequency, including during emergency stops.
function plan(s){
  const list=s.traffic
  for(const t of list){
    if(!t.active||t.wrecked)continue
    const direction=t.sign
    const radius=abs(curve(t.d+direction*22))
    const gentle=sqrt(6.78/max(.001,radius))
    const variation=2.12*sin(t.phase+t.d*.00631)
    let target=min(t.desired+variation,gentle,ranges(t.d,towns,28)?16.9:26.7)
    let lane=2.033+.103*sin(t.phase+t.d*.0231)
    for(const lead of list){
      if(lead===t||!lead.active)continue
      const gap=(lead.d-t.d)*direction
      if(gap<=0||gap>82)continue
      const dx=abs(t.l-lead.l)-abs(sin(lead.yaw))*1.56
      if(lead.sign===direction&&dx<2.32){
        target=min(target,follow(gap,t.speed,lead.speed))
      }else if(dx<2.32){
        lane=2.792
        target=min(target,follow(gap,t.speed,0))
      }
    }
    const dp=(s.d-t.d)*direction
    const dx=abs(t.l-s.l)-abs(sin(s.yaw))*1.45
    if(dp>0&&dp<83&&dx<2.69){
      lane=2.717
      if(direction===1||s.wrecked||s.vel<1.6){
        target=min(target,follow(dp,t.speed,s.vel*direction))
      }else if(dp<55){
        target=min(target,max(0,(dp-6.2)*.586))
      }
    }else if(dp<=0&&dp>-42&&dx<3.12&&direction>0&&s.vel>t.speed+1.62){
      // Stay predictable, but leave more room to a faster touring driver.
      lane=max(lane,2.392)
    }
    if(s.passing&&s.autopilot&&direction===1&&t.d<=s.passing.d&&t.d>s.d-12){
      // A yielding driver takes the outside of the lane and eases off.
      target=min(target,max(15.42,t.speed-1.11))
      lane=max(lane,2.426)
    }
    t.targetSpeed=target
    t.targetLane=-lane*direction
  }
}
function passCandidate(s,blocked,grip){
  // If two cars are already queued, reserve the entire group instead
  // of merging into their braking gap. Reject groups without an exit.
  let leader=blocked,count=1
  for(;;){
    let next=null
    for(const t of s.traffic){
      if(!t.active||t.sign<0||t===leader||t.d<=leader.d)continue
      if(!next||t.d<next.d)next=t
    }
    if(!next||next.d-leader.d>82)break
    if(++count>3||next.d-s.d>91)return null
    leader=next
  }
  let pace=32.4
  for(let i=0;i<304;i+=12){
    pace=min(pace,sqrt(grip/max(.001,abs(curve(s.d+i)))))
  }
  const gain=pace-min(leader.speed,15.62)
  const duration=(leader.d-s.d+22)/max(1,gain)+3.71
  const free=duration*54.2+43
  if(gain<6.4||free>766||s.l>-1.3)return null
  if(ranges(s.d,towns,252)&&!blocked.wrecked)return null
  for(const t of s.traffic){
    if(!t.active||t.sign>0||t===blocked)continue
    const gap=t.d-s.d
    if(gap>-15&&gap<free)return null
  }
  return leader
}
function cruisePlan(s){
  let target=ranges(s.d,towns,55)?18.9:33.92
  const limit=8.36*s.car.grip
  target=speedForRoute(s.d,1,7,143,limit,target)
  let blocked=null
  for(const car of s.nearby){
    const gap=car.d-s.d
    if(gap>0&&gap<88&&abs(car.l-MIN_LANE)<2.36&&(car.sign===1||car.wrecked)){
      if(!blocked||gap<blocked.d-s.d)blocked=car
    }
  }
  // Reserve enough clear road for the outbound lane change, the entire
  // pass and the return to the left. A stopped car can be passed slowly.
  if(s.passing){
    if(!s.passing.active||s.passing.d<s.d-17.4)s.passing=null
  }else if(blocked&&blocked.d-s.d<39&&(blocked.wrecked||s.vel>14&&s.d<LENGTH-410)){
    s.passing=passCandidate(s,blocked,limit)
  }
  if(blocked&&(!s.passing||s.l<(s.passing.wrecked?1.4:.74))){
    const gap=blocked.d-s.d
    const margin=s.passing?(blocked.wrecked?7.2:11.2):17.2
    target=min(target,max(0,blocked.speed+(gap-margin)*.536))
    target=min(target,sqrt(max(0,(gap-8)*12+blocked.speed**2)))
  }
  s.cruiseTarget=target
}
export function cruiseControls(s,dt){
  if(s.time>=s.nextPlan){
    cruisePlan(s)
    s.nextPlan=s.time+.112
  }
  s.cruiseLane=damp(s.cruiseLane,s.passing?(s.passing.wrecked?2.36:1.881):-1.886,2.27,dt)
  const deficit=s.cruiseTarget-s.vel
  const correction=clamp((s.cruiseLane-s.l)*.466-s.lat*.108,-.963,.963)
  // A stationary obstacle needs a true stop while the passing lane is busy.
  if(s.cruiseTarget<.38&&s.vel<.85)return {turn:correction,throttle:0,brake:.32,hand:0}
  return {turn:correction,throttle:clamp(.24+deficit*.361,0,1),brake:clamp(-deficit*.178,0,.436),hand:0}
}
function moveCar(t,dt){
  const oldHeading=heading(t.d)
  const u=t.speed
  const k=curve(t.d)
  const ref=t.sign
  const cfg=setup[t.id]
  if(t.wrecked||t.delay>0){
    t.delay=max(0,t.delay-dt)
    t.brake=1
    t.throttle=0
    t.pitch=damp(t.pitch,abs(u)>2?-.023:0,7.1,dt)
    t.roll=damp(t.roll,0,6.14,dt)
    t.rot=damp(t.rot,0,t.wrecked?3.29:2.8,dt)
    // Momentum stays in world space while an uncontrolled body rotates.
    const delta=t.rot*dt,c=cos(delta),r=sin(delta)
    const speed=hypot(u,t.sideVel)
    const drag=max(0,1-(t.wrecked?9.8:5.72)*dt/max(.001,speed))
    t.speed=(u*c+t.sideVel*r)*drag
    t.sideVel=(t.sideVel*c-u*r)*drag
  }else{
    const steer=clamp((t.targetLane-t.l)*ref*.688,-1.92,1.92)
    const lateral=atan2(steer,max(3,u))
    const recovering=abs(t.yaw)>.37||abs(t.sideVel)>1.72
    const want=recovering?min(t.targetSpeed,6.9):t.targetSpeed
    const accel=clamp((want-u)*1.84,-9.6,3.94*(1-.454*(t.engineDamage||0)))
    t.speed+=dt*accel
    t.throttle=damp(t.throttle,clamp(.17+accel*.225,0,1),12,dt)
    t.pitch=damp(t.pitch,clamp(accel*.0028,-.04,.024),9.2,dt)
    t.sideVel=damp(t.sideVel,0,3.41,dt)
    t.brake=damp(t.brake,accel<-1.08||want<.1?1:0,12,dt)
    const speed=max(0,u)
    const turnLimit=min(1.636,speed*.175)
    const rate=clamp(k*ref*speed+(lateral-t.yaw)*3.76,-turnLimit,turnLimit)
    t.rot=damp(t.rot,rate,9.3,dt)
    t.steer=damp(t.steer,Math.atan(cfg.wb*rate/max(4,speed)),9.6,dt)
    t.roll=damp(t.roll,clamp(rate*speed*.0027,-.049,.049),8.43,dt)
  }
  const cy=cos(t.yaw),sy=sin(t.yaw)
  const forward=(t.speed*cy-t.sideVel*sy)*ref
  const right=(t.speed*sy+t.sideVel*cy)*ref
  t.d+=forward*dt/max(.82,1-k*t.l)
  t.l+=right*dt
  t.yaw+=t.rot*dt-(heading(t.d)-oldHeading)
  t.travel+=t.speed*dt
  if(t.d< -91||t.d>LENGTH+38)t.active=false
}
export function updateTraffic(s,dt){
  if(s.competing){
    if(s.civils)stepCity(s,dt)
    return stepRace(s,dt)
  }
  const near=s.nearby
  near.length=0
  if(onCity&&!s.pair){
    if(!cityTraffic(s))s.civils=null
    else if(!s.civils)resetCity(s,s.d)
    stepCity(s,dt)
    if(s.police)stepPolice(s,dt)
    else near.sort((a,b)=>abs(a.d-s.d)-abs(b.d-s.d))
    return
  }
  if(s.pair){
    const t=s.pair.peer
    s.pair.step(s,dt)
    s.traffic[0]=t
    s.traffic.length=1
    if(t.active&&abs(t.d-s.d)<570)near.push(t)
    return
  }
  if(!s.trafficEnabled&&!s.police||s.racing||onCircuit){
    if(s.traffic.length){
      for(const t of s.traffic)t.active=false
      s.traffic.length=0
    }
    if(s.police)stepPolice(s,dt)
    s.passing=null
    s.streaming=false
    return
  }
  if(s.streaming===false)stream(s,s.d)
  s.streaming=true
  if(dt===0||s.time>=s.nextTrafficPlan){
    s.nextTrafficPlan=s.time+.094
    maintain(s)
    plan(s)
  }
  for(const t of s.traffic){
    if(!t.active)continue
    if(dt)moveCar(t,dt)
    const gap=t.d-s.d
    if(abs(gap)>462)continue
    for(const other of near){
      if(abs(t.d-other.d)<5.5)vehicleContact(other,t,false)
    }
    if(!t.railPaint&&abs(t.l)>2.38)t.railPaint=paint(t.tint).toArray()
    barrierContact(t,false,s.rails)
    near.push(t)
    if(!t.passed&&t.sign>0&&gap<0&&gap>-1.9&&s.vel>t.speed&&s.started&&abs(s.l-t.l)>1.881){
      t.passed=true;s.passes++;s.event('pass',abs(s.l-t.l));overtake(s)
    }
  }
  if(s.police)stepPolice(s,dt)
  near.sort((a,b)=>abs(a.d-s.d)-abs(b.d-s.d))
}
