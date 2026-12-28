// How the computer drivers race on the circuit. They follow the racing line,
// brake for the bends on it, and use the width of the track to go past.
import {driverSkill} from './difficulty.js'
import {packPace,packSpeed} from './pack.js'
import {clamp,curve,gapTo,halfWidth,lineCurve,racingLine,smooth} from './route.js'
const {abs,ceil,cos,max,min,sign,sin,sqrt}=Math

const forward=t=>(t.vel??t.speed)*cos(t.yaw)-t.sideVel*sin(t.yaw)
// Keep the three kinds of car close enough to race each other.
const balance=[.5,-.1,1.15]
const room=t=>2.5+min(1.1,1.7*abs(sin(t.yaw)))

// The fastest speed from which every bend ahead can still be taken.
export function circuitPace(t,level,reserve=1){
  if(t.formula)return grandPrixPace(t,level,reserve)
  const p=t.driver,u=max(0,t.speed),wet=t.wetness
  const grip=(p.grip+1.15+1.35*level+balance[t.carId])*(1.06-.16*wet-.02*t.rain)*reserve
  const brake=(p.brake+2.1+1.5*level)*(1.05-.13*wet)*reserve
  const away=t.offset||0,lead=u*.22+4
  let limit=1e4
  for(let i=0;i<=420;i+=i<120?6:12){
    const d=t.d+i,k=max(abs(lineCurve(d)),away*abs(curve(d))*.8)
    if(k<.0012)continue
    const style=1+.035*sin(p.phase+d*.0063)+.02*sin(p.phase*2.7+d*.0184)
    // Downforce lets a fast bend be taken a little faster still.
    const hold=grip*style*(1+.05*smooth(.012,.003,k))
    limit=min(limit,hold/k+2*brake*max(0,i-lead))
  }
  return sqrt(limit)
}

// Downforce grows with the square of the speed, so both the corner limit and
// the brakes do. Work back from the furthest bend.
function grandPrixPace(t,level,reserve){
  const p=t.driver,u=max(0,t.speed),wet=t.wetness,skill=(.80+.075*level)*(1+(p.grip-7.29)*.06)
  const mu=1.72*skill*reserve*(1-.17*wet-.02*t.rain),g=9.81,aero=.00031,away=t.offset||0
  let v2=1.2e4
  const reach=60+u*u/42
  for(let i=ceil(reach/6)*6;i>=0;i-=6){
    const d=t.d+i,k=max(abs(lineCurve(d)),away*abs(curve(d))*.8)
    const style=1+.02*sin(p.phase+d*.0063)
    const room=k-mu*style*g*aero
    if(room>0)v2=min(v2,mu*style*g/room)
    if(i>u*.12+2)v2+=2*6*mu*.80*g*(1+aero*v2)
  }
  return sqrt(v2)
}
export function circuitPlan(s,t){
  const race=s.race,field=s.civils?race.order.concat(s.civils.map(car=>({car}))):race.order,u=max(0,t.speed),free=packSpeed(s,t,circuitPace(t,driverSkill(race.difficulty),packPace(s,t)))
  const ahead=t.d+u*.42,line=racingLine(ahead)
  const edgeL=1.35-halfWidth(ahead,-1),edgeR=halfWidth(ahead,1)-1.35
  let target=free,lane=line,low=edgeL,high=edgeR,leader=null,lead=Infinity
  // Off the grid, keep to the starting column until the field has spread out.
  if(t.d<110)lane=t.side*3.4+(line-t.side*3.4)*smooth(60,110,t.d)
  for(const row of field){
    const b=row.car||s
    if(b===t||b.finished||b.active===false)continue
    const dz=gapTo(b.d,t.d),v=forward(b)
    if(dz< -13||dz>120)continue
    if(abs(dz)<7+max(0,-dz)*.2||dz<0&&dz> -11&&v>u+1){
      // Side by side: leave the other car its width.
      const hand=sign(t.l-b.l)||t.side
      if(hand>0)low=max(low,b.l+room(b)+.25)
      else high=min(high,b.l-room(b)-.25)
    }else if(dz>0&&dz<lead&&(abs(b.l-t.l)<room(b)+.3||abs(b.l-lane)<room(b))){
      leader=b;lead=dz
    }
  }
  if(leader){
    const v=forward(leader),closing=max(0,u-v)
    if(lead<min(110,16+closing*2.4)&&(v<free-.7||closing>1)){
      // Go past on the side with more room, and stay with that choice.
      if(t.time>t.commit){
        const right=edgeR-leader.l,left=leader.l-edgeL
        t.passSide=right>room(leader)+1.2&&(right>left||left<room(leader)+1.2)?1:-1
        t.commit=t.time+2.2
      }
      const wanted=leader.l+t.passSide*(room(leader)+.7)
      if(wanted>edgeL-.2&&wanted<edgeR+.2)lane=wanted
    }
  }
  if(low<=high)lane=clamp(lane,low,high)
  for(const row of field){
    const b=row.car||s
    if(b===t||b.finished||b.active===false)continue
    const dz=gapTo(b.d,t.d)
    if(dz<=0||dz>140)continue
    const v=forward(b),overlap=abs(t.l-b.l),width=room(b)
    if(overlap>width-.25)continue
    const free=dz-5.4-u*.16
    target=min(target,max(overlap>1&&v<2?3.2:0,sqrt(max(0,max(0,v)**2+15*max(0,free))),v+free*.9))
  }
  t.offset=smooth(1.2,4,abs(t.l-racingLine(t.d)))
  t.side=sign(lane)||t.side
  t.targetSpeed=max(0,target)
  // Pack rivals change their minds often. Move across smoothly, and stay
  // clear of the grass while doing so.
  if(t.pack){
    const from=clamp(t.targetLane,edgeL+.6,edgeR-.6)
    lane=from+clamp(clamp(lane,edgeL+.6,edgeR-.6)-from,-.24,.24)
  }
  t.targetLane=lane
}

// Steering for the lane, including how quickly the line itself moves across.
export function circuitSteer(t){
  const most=t.pack?min(4.2,.8+max(0,t.speed)*.12):5.2
  const rate=clamp((t.targetLane-t.l)*.95,-most,most)
  return clamp((rate-t.lat)*.17,-.963,.963)
}
