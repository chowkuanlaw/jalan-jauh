// Hard: the rivals race as a pack around the player. Each one drifts past,
// lets the player back through, then comes again. Whether the pack finally
// yields the win is drawn once at the start of the race.
import {FINISH,clamp,smooth} from './route.js'
const {abs,max,min,sin,cos,sign,PI}=Math

export const WIN_CHANCE=.3
// The extra a rival needs to stay with any player's car. It is spent only on
// holding a place in the pack, never on driving away.
export const packCar=car=>({...car,power:car.power*2.2,speed:car.speed*1.25,grip:car.grip*1.6})
// Cornering and braking reserve: more once a car has lost touch with the pack.
export function packPace(s,t){
  const lead=t.pack&&s.race.pack?.lead
  return lead?1.3+.36*smooth(14,55,lead.d-t.d)+(s.civils?.14*smooth(30,90,lead.d-t.d):0):1
}
// Slowest pace while the player is stopped, so that a race always ends.
const FLOOR=14
// Seconds from the line where the finale begins, and where it is settled.
const FINALE=26,SETTLE=10.5

export function makePack(cars,dice=Math.random){
  const start=dice()*2*PI
  return {
    win:dice()<WIN_CHANCE,
    // Often the finale looks lost before a win, or won before a defeat.
    tease:dice()<.7,
    closers:1+Math.floor(dice()*3),
    stage:0,vel:0,side:1,sideTime:0,lead:null,order:null,time:0,
    // Spread round the cycle, with unequal periods so the order never repeats.
    beat:new Map(cars.map((t,i)=>[t,{
      phase:start+i*2*PI/cars.length,period:27+dice()*13,reach:24+dice()*12,mean:1+dice()*7}]))
  }
}

// In a room the pack stays with the best placed human still racing.
function leadHuman(s){
  let best=null
  for(const row of s.race.order){
    const b=row.car||s
    if(row.finishTime!=null||row.out||b.finished||!row.player&&!b.net||b.active===false)continue
    if(!best||b.d>best.d)best=b
  }
  return best
}

export function stepPack(s,dt){
  const p=s.race.pack
  if(!p)return
  p.time+=dt
  const lead=p.lead=leadHuman(s)
  if(!lead)return
  p.vel+=(max(0,lead.vel)-p.vel)*min(1,dt*3)
  // The pack ahead keeps to one side and leaves the other open. It changes
  // side only when the player is not already coming alongside.
  if(p.time>p.sideTime&&lead.l*p.side>.7){
    let beside=false
    for(const t of p.beat.keys())if(t.d>lead.d-3&&t.d<lead.d+24)beside=true
    if(!beside){p.side=-sign(lead.l);p.sideTime=p.time+6}
  }
  const left=(FINISH-lead.d)/max(20,p.vel)
  if(p.stage<1&&left<FINALE+(s.civils?6:0))p.stage=1
  if(p.stage<2&&left<SETTLE+(s.civils?6:0))p.stage=2
  // The cars best placed to attack take the leading parts.
  if(p.stage)p.order=[...p.beat.keys()].filter(t=>!t.wrecked&&!t.finished).sort((a,b)=>b.d-a.d)
}

function goal(p,t){
  if(!p.stage){
    const b=p.beat.get(t),w=2*PI/b.period,a=b.phase+w*p.time
    return [b.mean+b.reach*sin(a),b.reach*w*cos(a)]
  }
  const i=p.order.indexOf(t)
  if(i<0)return [-30,0]
  const ahead=p.stage===2||!p.tease?(p.win?0:p.closers):(p.win?1:0)
  return [i<ahead?13+(ahead-1-i)*10:-10-(i-ahead)*9,0]
}

// The speed that brings this car to its place in the pack.
export function packSpeed(s,t,free){
  const p=s.race.pack
  if(!p?.lead||!p.beat.has(t))return free
  const [place,drift]=goal(p,t),error=place-(t.d-p.lead.d)
  let want=p.vel+drift+clamp(error*(p.stage?.8:.42),-13,22)
  // Let the player by without braking in front of the player's nose.
  const gap=t.d-p.lead.d
  if(gap>0&&gap<20&&abs(t.l-p.lead.l)<2.4)want=max(want,p.vel+1.5)
  // Flames when a rival has to work to come back.
  t.packHurry=want>t.vel+4&&t.vel>24&&gap<4
  return min(free,max(FLOOR,want))
}

// The side to hold while in front of the player, or 0 when free to choose.
export function packSide(s,t){
  const p=s.race.pack
  if(!p?.lead)return 0
  const gap=t.d-p.lead.d
  return gap>5&&gap<75?p.side:0
}
