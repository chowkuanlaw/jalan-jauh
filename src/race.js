import {difficultyNames,driverSkill} from './difficulty.js'
import {climate} from './climate.js'
import {damp,resetChassis,setRatio,stepChassis,suspension} from './chassis.js'
import {barrierContact,vehicleContact} from './contact.js'
import {garageCars,lineup,modelOf,paint} from './motor.js'
import {NetCar} from './net-car.js'
import {onCircuit} from './venue.js'
import {circuitPlan,circuitSteer} from './circuit-plan.js'
import {packPace,makePack,packCar,packSide,packSpeed,stepPack} from './pack.js'
import {rivalBoost,overtake} from './boost.js'
import {GRID_L,FINISH,ORIGIN,clamp,curve,gapTo,lapsApart,smooth} from './route.js'

const {abs,cos,sin,max,min,sign,sqrt,exp}=Math
export {difficultyNames}
export const raceGrid=[
  {name:'A. Zikri',carId:1,tint:1},
  {name:'Wei Han',carId:0,tint:4},
  {name:'K. Kumar',carId:2,tint:3},
  {name:'Farah N.',carId:1,tint:2},
  {name:'J. Anak Jugah',carId:0,tint:6}
]

// Reaction time in s, throttle limit, cornering and braking acceleration
// in m/s², terminal speed in m/s. Pace depends only on the driver, road,
// surface and car. A slower player doesn't slow a clear road ahead.
const drivers=[
  {reaction:.24,power:.693,grip:7.18,brake:5.11,top:48.6,phase:1.6},
  {reaction:.17,power:.757,grip:7.37,brake:5.36,top:48.1,phase:5.8},
  {reaction:.32,power:.859,grip:7.27,brake:5.22,top:46.5,phase:3.3},
  {reaction:.36,power:.769,grip:7.48,brake:5.47,top:50.1,phase:4.7},
  {reaction:.41,power:.708,grip:7.15,brake:5.31,top:49.3,phase:.1}
]

function weather(s,t){
  if(s.weather!=null)climate(t,s.weather,t.d)
  else{
    t.rain=s.rain
    t.wetness=s.wetness
    t.cover=s.cover||0
  }
  t.sampleWater=s.sampleWater
}

// Use the same engine, tyres, gearbox, brakes, active aero and suspension
// as Drive. The speed alias exposes the ordinary traffic collision API.
export class Opponent {
  constructor(s,i,difficulty,slot=i,garage=null){
    const level=driverSkill(difficulty)
    const driver=this.driver=drivers[i]
    const entry=garage==null?raceGrid[i]:{...raceGrid[i],carId:garageCars[garage].base,tint:garageCars[garage].tint}
    this.name=entry.name
    this.grid=slot+1
    this.variant=this.id=this.carId=entry.carId
    if(garage!=null){this.formula=true;this.garage=garage;this.variant=modelOf(garage)}
    this.tint=entry.tint
    this.car=garage==null?lineup[this.id]:garageCars[garage]
    // On Hard the rivals hunt as a pack around the player.
    this.pack=difficulty===2
    if(this.pack)this.car=packCar(this.car)
    this.railPaint=paint(this.tint).toArray()
    this.side=slot%2?1:-1
    this.l=this.targetLane=this.lane=this.side*GRID_L
    this.d=this.before=ORIGIN+(2-(slot>>1))*17.5
    this.time=this.delay=this.travel=this.commit=0
    this.repairs=0
    // At most one pending independent collision per entrant. Cars outside
    // the camera need no render-time allocation or particle simulation.
    this.lastImpact=null
    this.phase=driver.phase
    this.sign=1
    this.active=true
    this.passed=false
    this.finished=false
    this.finishTime=null
    this.assist='tour'
    this.autopilot=true
    this.manual=false
    this.reaction=this.pack?.08+driver.reaction*.4:driver.reaction*(.71-.19*level)
    this.power=min(1,driver.power+(onCircuit?.12:0)+.217*level)
    this.desired=driver.top+(this.pack?45:12.6*level)
    this.targetSpeed=0
    this.input={throttle:0,turn:0,brake:0,hand:0}
    weather(s,this)
    resetChassis(this)
  }
  get speed(){return this.vel}
  set speed(v){this.vel=v}
  get kmh(){return abs(this.vel)*3.6}
  setRatio(snap){return setRatio(this,snap)}
  event(){}
}

function entry(name,grid,carId,tint,d,car){
  return {name,grid,carId,tint,d,car,player:!car,place:grid,finishTime:null}
}

// In a Grand Prix car on the circuit the others drive them too.
export const grandPrixRivals=garage=>garageCars.map((c,i)=>c.formula&&i!==garage?i:-1).filter(i=>i>=0).slice(0,raceGrid.length)
export function resetRace(s){
  const level=Number.isInteger(s.difficulty)&&difficultyNames[s.difficulty]?s.difficulty:0
  if(s.roomGrid){roomRace(s,level);return}
  const order=[],rivals=onCircuit&&s.formula?grandPrixRivals(s.garage):null
  s.traffic=[]
  s.l=GRID_L
  for(let i=0;i<raceGrid.length;i++){
    const t=new Opponent(s,i,level,i,rivals?.[i]??null)
    s.traffic.push(t)
    order.push({...entry(t.name,t.grid,t.id,t.tint,t.d,t),garage:t.garage})
  }
  const player=entry('You',6,s.carId,null,s.d,null)
  order.push(player)
  s.race={order,player,difficulty:level,total:order.length,place:order.length,
    gap:order[0].d-s.d,ahead:0,behind:null,leaderGapTime:null,elapsed:0,nextPlan:0}
  if(level===2)s.race.pack=makePack(s.traffic,s.dice)
}

// A multiplayer grid. The host drives the computer cars. Every other car is
// placed by the messages its owner sends.
function roomRace(s,level){
  const order=[]
  let player
  s.traffic=[]
  for(const [slot,row] of s.roomGrid.entries()){
    if(row.me){
      s.l=(slot%2?1:-1)*GRID_L
      s.d=ORIGIN+(2-(slot>>1))*17.5
      order.push(player=entry('You',slot+1,s.carId,null,s.d,null))
      continue
    }
    const t=row.drive?Object.assign(new Opponent(s,slot%drivers.length,level,slot,garageCars[row.g]?.formula?row.g:null),{name:row.n,owner:row.id}):new NetCar(row,slot)
    s.traffic.push(t)
    order.push({...entry(t.name,t.grid,t.id,t.tint,t.d,t),garage:row.g})
  }
  s.race={room:true,order,player,difficulty:level,total:order.length,place:player.grid,
    gap:0,ahead:0,behind:null,leaderGapTime:null,elapsed:0,nextPlan:0}
  if(level===2)s.race.pack=makePack(s.traffic.filter(t=>!t.net),s.dice)
}

// The race goes on for the others once this player has crossed the line.
export function raceAfterFinish(s,dt){
  if(dt)stepRace(s,dt)
  scoreRace(s,s.d,dt)
}

// Look ahead far enough to brake for the next turn. Braking distance
// combines the driver's reserve, current grip and a short reaction time.
export function pace(t,level,reserve=1){
  const p=t.driver,u=max(0,t.speed)
  const dampness=t.wetness*(1-.53*t.lamps)
  const grip=(p.grip+2.18*level)*reserve*(1.077-.085*dampness-.025*t.rain)
  const decel=(p.brake+2.12*level)*reserve*(1.06-.078*dampness)
  const margin=9.7+u*.247
  let limit=t.desired*t.desired
  for(let i=0;i<=246;i+=6){
    const d=t.d+i,k=abs(curve(d))
    if(k<.001)continue
    const style=1+.049*sin(p.phase+d*.00634)+.031*sin(p.phase*2.7+d*.0184)
    limit=min(limit,grip*style/k+2*decel*max(0,i-margin))
  }
  return sqrt(limit)
}

function leadingSpeed(t){
  return t.vel*cos(t.yaw)-t.sideVel*sin(t.yaw)
}
function clearance(other){
  return 2.26+min(.95,1.58*abs(sin(other.yaw)))
}

function openSide(s,t,side,gap,leader){
  for(const row of s.race.order){
    const b=row.car||s
    if(b===t||b===leader||b.finished)continue
    const dz=b.d-t.d
    if(dz< -12-max(0,b.vel-t.vel)*1.3||dz>min(86,gap+14))continue
    if(dz< -5.3&&b.vel<2&&b.l*side<.4)continue
    if(b.l*side<-.68&&(!row.car||b.side!==side))continue
    if(abs(b.l)<.68&&dz>5.6&&abs(b.l-t.l)<2.78)continue
    return false
  }
  return true
}

function plan(s,t){
  if(onCircuit){circuitPlan(s,t);return}
  const race=s.race,u=max(0,t.speed)
  const free=packSpeed(s,t,pace(t,driverSkill(race.difficulty),packPace(s,t)))
  let target=free,side=t.side,leader=null,gap=Infinity,close=false
  for(const row of race.order){
    const b=row.car||s
    if(b===t||b.finished)continue
    const dz=b.d-t.d
    if(dz< -45||dz>132)continue
    const margin=clearance(b)
    if(dz> -21&&dz<44)close=true
    if(dz>0&&dz<gap&&abs(t.l-b.l)<margin+.21){
      leader=b
      gap=dz
    }
  }

  // Commit before drawing alongside. The occupied lane check includes
  // approaching cars from behind and the intended side of other passers.
  if(leader&&t.time>t.commit&&t.d-ORIGIN>34&&gap>5.7){
    const v=leadingSpeed(leader),closure=max(0,u-v)
    if(gap<min(125,40+closure*2.07)&&
        (v<free-.86||closure>1.2||leader.wrecked||leader.delay>.12)){
      const choice=abs(leader.l)>.56?-sign(leader.l):side
      if(openSide(s,t,choice,gap,leader)){
        side=choice
        t.commit=t.time+2.42
      }
    }
  }

  // On open road move from the outside entry towards the apex. When
  // someone is alongside, hold a predictable line and leave a car width.
  const apex=curve(t.d+9)*144-curve(t.d+69)*78
  const line=clamp(apex,-1,1)*1.39+.29*side
  const paired=close||t.d-ORIGIN<72||t.time<t.commit
  let lane=paired?1.87*side:line
  if(!paired&&abs(t.l)>.83)side=sign(t.l)
  // In front of the player, leave one lane open for the next pass.
  const open=t.time>t.commit?packSide(s,t):0
  if(open){side=open;lane=1.87*side}
  let low=-2.87,high=2.87
  for(const row of race.order){
    const b=row.car||s
    if(b===t||b.finished)continue
    const dz=b.d-t.d
    if(dz< -10||dz>96)continue
    const v=leadingSpeed(b)
    const margin=clearance(b)
    const overlap=abs(t.l-b.l)
    if(dz<8&&dz> -9.8&&overlap>.69){
      side=sign(t.l-b.l)
      lane=side*1.9
      t.commit=max(t.commit,t.time+.64)
      if(side>0)low=max(low,b.l+margin+.3)
      else high=min(high,b.l-margin-.3)
    }else if(dz>0&&abs(b.l)<.79&&v<free-1){
      if(side>0)low=max(low,b.l+margin+.34)
      else high=min(high,b.l-margin-.34)
    }
  }
  // Keep the entire open corridor when two cars split around a stopped
  // vehicle. Neither driver should steer back into it to make room for
  // the car passing on its far side.
  if(low<=high)lane=clamp(lane,low,high)
  lane=clamp(lane,-2.87,2.87)
  for(const row of race.order){
    const b=row.car||s
    if(b===t||b.finished)continue
    const dz=b.d-t.d
    if(dz<=0||dz>139)continue
    const v=leadingSpeed(b),margin=clearance(b),overlap=abs(t.l-b.l)
    const onLine=abs(lane-b.l)<margin
    if(overlap>margin+.08&&!onLine)continue
    // A following driver's service brake retains space for an emergency
    // stop, but releases progressively once a new lane is actually clear.
    const parked=1-smooth(1.6,6,v)
    const delta=dz-5.67-8.12*parked
    const stop=sqrt(max(0,max(0,v)**2+15.2*max(0,delta-u*.28)))
    const follow=max(0,v+(delta-.275*u)*.986)
    // Reserve room to steer from rest. A queued car can creep forward
    // once the other lane clears, even if the obstacle never moves.
    const room=dz-5.25-2.37*max(0,margin+.08-overlap)
    const creep=v>=0&&!onLine&&parked>0?clamp(room*.93,0,4.35)*parked:0
    target=min(target,max(creep,min(stop,follow)))
  }
  t.side=side
  t.targetSpeed=target
  t.targetLane=lane
}

export function navigate(t,dt){
  t.delay=max(0,t.delay-dt)
  const u=t.speed
  const input=t.input
  t.lane=damp(t.lane,t.targetLane,3.8,dt)
  if(t.wrecked){
    t.wreckTime+=dt
    if(t.wreckTime>3.1&&abs(u)<2)t.yaw=damp(t.yaw,0,3.14,dt)
    // Repairs happen at rest where the car actually came to a stop.
    if(t.wreckTime>=5&&abs(u)<.55){
      resetChassis(t)
      t.repairs++
      t.lastImpact=null
      t.delay=.25
      t.commit=t.time+.91
    }
  }
  // A pack rival left standing sideways off the road straightens up and rejoins.
  if(t.pack&&!t.wrecked){
    t.stuck=t.time>5&&abs(u)<1.5&&t.targetSpeed>8?(t.stuck||0)+dt:0
    if(t.stuck>2.5){resetChassis(t);t.stuck=0;t.delay=.25}
  }
  const lost=abs(t.yaw)>.42||abs(t.sideVel)>3.42
  const want=lost?min(8.9,t.targetSpeed):t.targetSpeed
  const deficit=want-u
  const waiting=t.time<t.reaction||t.delay>0||t.wrecked
  input.turn=onCircuit?circuitSteer(t):clamp((t.lane-t.l)*.466-t.lat*.108,-.963,.963)
  // Launch at the traction limit, then settle into each driver's own pace.
  const throttle=t.power+(1-t.power)*(1-smooth(42,104,t.d-ORIGIN))
  input.throttle=waiting?0:clamp(.19+deficit*.364,0,throttle)
  input.brake=waiting?(u>.1 ? .44:.25):want<.4&&u<1 ? .36:clamp(-deficit*.173,0,.91)
  stepChassis(t,input,dt)
  t.travel+=t.vel*dt
}

function runOff(t,dt){
  // Let the car coast out of the visible finish chute rather than stop
  // on the line. The official distance and time are already locked.
  t.d+=max(1,t.vel)*dt
  // Keep clear of the player's car, parked past the line on the other side.
  t.l=damp(t.l,onCircuit?-3:1.9,3.4,dt)
  t.travel+=t.vel*dt
  t.yaw=damp(t.yaw,0,3.6,dt)
  t.roll=damp(t.roll,0,5.2,dt)
  t.steer=damp(t.steer,0,5.2,dt)
  if(t.d>FINISH+(onCircuit?420:105))t.active=false
}

function visible(s){
  const near=s.nearby
  near.length=0
  if(s.civils)for(const t of s.civils)if(t.active&&abs(gapTo(t.d,s.d))<=462)near.push(t)
  for(const t of s.traffic)if(t.active&&abs(gapTo(t.d,s.d))<=462)near.push(t)
  near.sort((a,b)=>abs(gapTo(a.d,s.d))-abs(gapTo(b.d,s.d)))
}

export function stepRace(s,dt){
  const r=s.race
  if(!s.started||!dt){
    if(!dt)standings(s)
    visible(s)
    return
  }
  stepPack(s,dt)
  if(r.elapsed>=r.nextPlan){
    r.nextPlan=r.elapsed+(r.pack?.05:.078)
    for(const row of r.order){
      if(row.player||row.finishTime!=null||row.car.net)continue
      weather(s,row.car)
      plan(s,row.car)
    }
  }
  const list=s.traffic
  for(const t of list){
    if(!t.active)continue
    t.before=t.d
    t.time=r.elapsed+dt
    if(t.finished)runOff(t,dt)
    else if(t.net)t.step(dt)
    else{rivalBoost(s,t,dt);navigate(t,dt)}
  }
  // Opponents remain fully simulated even kilometres outside the camera.
  for(let i=0;i<list.length;i++){
    const t=list[i]
    if(t.finished||t.net&&!t.solid)continue
    for(let j=0;j<i;j++){
      const b=list[j]
      if(t.net&&b.net||b.net&&!b.solid)continue
      if(b.finished||abs(gapTo(t.d,b.d))>=5.5)continue
      const laps=lapsApart(b.d,t.d)
      t.d+=laps
      vehicleContact(b,t,false)
      t.d-=laps
    }
    if(t.net)continue
    barrierContact(t,false,s.rails)
    suspension(t,dt)
  }
  visible(s)
}

function crossing(body,from,start,dt){
  const speed=max(.01,leadingSpeed(body)/(1-body.l*curve(from)))
  return start+clamp((FINISH-from)/speed,0,dt)
}

function byPlace(a,b){
  if(a.finishTime!=null||b.finishTime!=null){
    if(a.finishTime==null)return 1
    if(b.finishTime==null)return -1
    return a.finishTime-b.finishTime||a.grid-b.grid
  }
  return b.d-a.d||a.grid-b.grid
}
function standings(s){
  const r=s.race,order=r.order
  for(const row of order)row.d=row.finishTime==null?clamp((row.car||s).d,0,FINISH):FINISH
  order.sort(byPlace)
  for(let i=0;i<order.length;i++)order[i].place=i+1
  const i=r.player.place-1
  r.place=i+1
  r.gap=max(0,order[0].d-r.player.d)
  r.ahead=i>0?max(0,order[i-1].d-r.player.d):null
  r.behind=i+1<r.total?max(0,r.player.d-order[i+1].d):null
}

// The race closes some time after the winner is home, so one slow driver
// cannot hold up a room. Alone, the clock starts when the player is home.
export const CLOSING=120
function close(s){
  const r=s.race
  let first=r.room?null:r.player.finishTime
  if(r.room)for(const row of r.order)if(row.finishTime!=null&&(first==null||row.finishTime<first))first=row.finishTime
  r.closes=first==null?null:first+CLOSING
  if(first==null||r.elapsed<=r.closes)return
  for(const row of r.order){
    // Another driver's result may still be on its way.
    if(row.finishTime!=null||row.out||row.car?.net&&r.elapsed<=r.closes+3)continue
    retire(row)
  }
}
export function retire(row){
  if(row.finishTime!=null)return
  row.out=true
  if(row.car){row.car.finished=true;row.car.active=false}
}
export const raceOver=s=>!!s.race&&s.race.order.every(r=>r.finishTime!=null||r.out)
// Once over the line the car rolls out and stops a little past it.
export function coast(s,dt){
  const r=s.rollOut
  s.time+=dt
  if(!r)return
  r.time+=dt
  const left=exp(-r.speed*r.time/r.length)
  s.d=FINISH+r.length*(1-left)
  s.vel=r.speed*left
  s.l=damp(s.l,onCircuit?4.2:-1.9,1.5,dt)
  s.yaw=damp(s.yaw,0,5,dt)
  s.roll=damp(s.roll,0,5,dt)
  s.pitch=damp(s.pitch,0,5,dt)
  s.steer=damp(s.steer,0,6,dt)
  s.frontWheel+=dt*s.vel/.343
  s.rearWheel+=dt*s.vel/.351
}

// Commit the standings only after resolving the player and barrier
// impulses, so a last-metre contact is reflected in the result.
export function scoreRace(s,before,dt){
  const r=s.race,order=r.order
  for(const row of order){
    const t=row.car||s
    // Another driver's result comes from their own clock.
    if(row.finishTime!=null||t.net)continue
    if(t.d>=FINISH&&!t.wrecked){
      row.finishTime=crossing(t,row.player?before:t.before,r.elapsed,dt)
      if(!row.player){
        t.finished=true
        t.finishTime=row.finishTime
      }
    }
  }
  r.elapsed+=dt
  close(s)
  standings(s)
  if(r.player.finishTime!=null){
    s.runTime=r.player.finishTime
    r.leaderGapTime=max(0,s.runTime-order[0].finishTime)
  }
  if(s.finished){visible(s);return}
  for(const t of s.traffic){
    const gain=s.d-t.d
    if(gain< -5.2)t.passed=false
    if(!t.passed&&gain>1.34&&s.d>ORIGIN+3&&s.vel>t.speed&&abs(s.l-t.l)>1.84){
      t.passed=true
      s.passes++
      s.event('pass',abs(s.l-t.l))
      overtake(s)
    }
  }
  visible(s)
}
