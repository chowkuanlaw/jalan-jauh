// The chase: polis cars that hunt the player, roadblocks and a wanted level.
import {Opponent,navigate,pace} from './race.js'
import {packCar} from './pack.js'
import {circuitPace} from './circuit-plan.js'
import {bankStunts} from './boost.js'
import {onCircuit} from './venue.js'
import {barrierContact,vehicleContact} from './contact.js'
import {suspension} from './chassis.js'
import {LENGTH,clamp,gapTo,halfWidth,random} from './route.js'
const {abs,max,min,sign}=Math

export const MAX_HEAT=5
const units=[0,1,2,3,3,4]
const RISE=42,ESCAPE_GAP=85
const edge=(d,side)=>onCircuit?halfWidth(d,side)-1.3:2.85

export function resetPolice(s){
  s.police=s.mode==='chase'?{heat:1,rise:0,cops:[],next:3.5,block:26,bust:0,escape:0,bounty:0,takedowns:0,
    blocks:0,result:null,sent:0,near:Infinity,rng:random(s.seed??(Math.random()*1e9|0)),hit:null}:null
}
function officer(s,d,l,speed,parked=false){
  const c=new Opponent(s,s.police.sent++%5,2)
  Object.assign(c,{police:true,name:'Polis',carId:0,id:0,variant:3,tint:4,d,before:d,l,lane:l,targetLane:l,parked,grid:9,
    side:sign(l)||1,active:true,health:parked?2:3+s.police.heat*.7,hold:0,stamina:34+s.police.rng()*22+s.police.heat*4,siren:s.police.rng()*6})
  c.car=packCar(c.car)
  c.delay=0;c.reaction=0;c.power=1;c.desired=90;c.time=9
  c.vel=speed;c.gear=clamp(Math.round(speed/12),1,6)
  return c
}
function spawn(s){
  const p=s.police,ahead=p.heat>=3&&p.rng()<.35
  const d=ahead?s.d+230:s.d-(p.sent?80:52)-p.rng()*22
  if(d<5||d>LENGTH-60)return
  p.cops.push(officer(s,d,-1.9,max(18,ahead?s.vel*.7:s.vel+9)))
  s.event('police','unit')
}
// Two or three cars across the road with one way through.
function roadblock(s){
  const p=s.police,d=s.d+max(260,min(460,s.vel*7))
  if(d>LENGTH-250)return
  const slots=onCircuit?[-4.9,0,4.9]:[-2.05,2.05],open=Math.floor(p.rng()*slots.length)
  slots.forEach((l,i)=>{
    if(i===open)return
    const c=officer(s,d+(i%2)*1.2,l,0,true)
    c.yaw=(p.rng()<.5?-1:1)*1.32
    p.cops.push(c)
  })
  for(const t of s.civils??s.traffic)if(abs(t.d-d)<70&&!t.police)t.active=false
  p.blocks++
  s.event('police','roadblock')
}
function drive(s,c){
  const p=s.police,gap=gapTo(s.d,c.d) // positive while the police car is behind
  const skill=-.55+.32*p.heat,reserve=.93+.04*p.heat+(gap>60?.05:0)
  // A unit that has given its all falls away. That is the moment to vanish.
  const top=c.stamina>0?47+5*p.heat:min(24,s.vel*.6)
  const free=min(top,onCircuit?circuitPace(c,skill,reserve):pace(c,skill,reserve))
  let lane=c.targetLane,want=free
  if(gap>32)want=min(free,s.vel+clamp(gap*.2,4,8+2.2*p.heat))
  else if(gap>5.6){
    // Draw alongside on the side with more room.
    const room=x=>edge(c.d,x)-x*s.l
    c.side=c.hold>0?c.side:room(1)>room(-1)?1:-1
    lane=s.l+c.side*2.5;want=s.vel+3+p.heat*.8
    if(p.heat>=2&&c.hold<=0&&p.rng()<.02){lane=s.l;want=s.vel+7}
  }else if(gap>-5.6){
    // Beside the player: lean on them, harder as the heat rises.
    c.hold=1.2
    lane=s.l+(c.l<s.l?-1:1)*(p.heat>=2?1.35:2.2);want=s.vel+(gap>0?2.4:.6)
  }else{
    lane=s.l;want=max(p.heat<4?11:6,s.vel-1.5-p.heat*.8) // in front: slow them down
    if(gap< -70)want=max(12,s.vel*.75)
  }
  const list=[...(s.civils??s.traffic),...p.cops]
  for(const t of list){
    if(t===c||!t.active)continue
    const dz=gapTo(t.d,c.d)
    if(dz<=0||dz>70||abs(t.l-lane)>2.4)continue
    const v=t.speed*(t.sign??1)
    if(v>c.vel-1)continue
    const go=t.l>0?-1:1
    lane=t.l+go*2.7
    if(abs(c.l-t.l)<2.2)want=min(want,max(4,v+(dz-8)*.75))
  }
  c.targetLane=clamp(lane,-edge(c.d,-1),edge(c.d,1))
  c.targetSpeed=max(0,min(free,want))
}
function finish(s,result){
  const p=s.police
  if(p.result)return
  bankStunts(s)
  p.result=result
  s.finished=true;s.autopilot=false;s.nitroOn=s.push=s.draft=0
  s.rollOut=null
  s.event('chaseEnd',result)
}
export function stepPolice(s,dt){
  const p=s.police
  if(!p||p.result)return
  if(!s.started){for(const c of p.cops)place(s,c);return}
  p.rise+=dt
  if(p.rise>RISE&&p.heat<MAX_HEAT){p.rise=0;p.heat++;s.event('police','heat')}
  p.bounty+=dt*(18+p.heat*14)*(s.vel>8?1:0)
  // New units keep coming until the player is out of sight.
  const chasing=p.cops.filter(c=>!c.parked&&!c.wrecked).length
  p.next-=dt
  if(p.next<=0&&chasing<units[p.heat]&&p.escape<.35){spawn(s);p.next=chasing?13-p.heat:17-p.heat}
  p.block-=dt
  if(p.heat>=2&&p.block<=0&&s.vel>18){roadblock(s);p.block=34-p.heat*3+p.rng()*10}
  // A hard knock from the player wears a police car down.
  const hit=s.contact
  if(hit&&hit!==p.hit){
    p.hit=hit
    const c=hit.other
    if(c?.police&&hit.deltaV>1.6){
      c.health-=hit.deltaV*.62*(s.vel>=c.vel-1?1:.6)
      p.rise+=4
      if(c.health<=0&&!c.out){
        c.out=true;c.wrecked=true;c.wreckTime=0
        p.takedowns++;p.bounty+=1200
        s.event('stunt',{kind:'takedown',label:'Takedown',points:400,combo:1})
        s.stunts.score+=400;s.nitro=min(1,s.nitro+.25)
        s.event('police','takedown')
      }
    }
  }
  p.near=Infinity
  for(const c of p.cops){
    if(!c.active)continue
    c.time+=dt;c.hold-=dt;c.stamina-=dt
    if(c.parked&&!c.wrecked){c.targetSpeed=0;c.delay=1}
    else if(!c.wrecked){c.think=(c.think??0)-dt;if(c.think<=0){c.think=.06;drive(s,c)}}
    c.push=0
    navigate(c,dt)
    if(c.repairs&&c.out)c.active=false
    for(const t of p.cops)if(t!==c&&t.active&&abs(gapTo(t.d,c.d))<5.5)vehicleContact(t,c,false)
    for(const t of s.civils??s.traffic)if(t.active&&abs(gapTo(t.d,c.d))<5.5)vehicleContact(t,c,false)
    barrierContact(c,false,s.rails)
    suspension(c,dt)
    const gap=abs(gapTo(c.d,s.d))
    if(!c.wrecked&&!c.parked)p.near=min(p.near,gap)
    if(gap>(c.parked?500:430)||c.parked&&s.d-c.d>120||c.wrecked&&s.d-c.d>45)c.active=false
    place(s,c)
  }
  p.cops=p.cops.filter(c=>c.active)
  s.nearby.sort((a,b)=>abs(gapTo(a.d,s.d))-abs(gapTo(b.d,s.d)))
  // Boxed in and stopped, or wrecked with a unit close by.
  const held=p.near<9&&abs(s.vel)<4||s.wrecked&&p.near<60
  p.bust=clamp(p.bust+(held?dt/(s.wrecked?4.6:4.2-p.heat*.3):-dt*.45),0,1)
  if(p.near<42)p.met=true
  if(p.sent>0)p.escape=clamp(p.escape+(p.near>ESCAPE_GAP&&s.vel>4&&(p.met&&s.runTime>40||s.runTime>75)?dt/(5+p.heat):-dt*.3),0,1)
  if(p.bust>=1)finish(s,'busted')
  else if(p.escape>=1||s.d>=LENGTH-30){p.bounty+=1500*p.heat;finish(s,'escaped')}
}
function place(s,c){if(c.active&&abs(gapTo(c.d,s.d))<462)s.nearby.push(c)}
// Escaping pays the whole bounty. The police keep most of it otherwise.
export const chasePay=p=>Math.round(p.bounty*(p.result==='escaped'?1:.2)/10)*10
