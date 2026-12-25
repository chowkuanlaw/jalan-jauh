// Another driver's car in a room race. Its owner simulates it; here it is
// steered smoothly towards the latest position that owner sent.
import {resetChassis} from './chassis.js'
import {onCircuit} from './venue.js'
import {GRID_L,LENGTH,clamp,curve} from './route.js'
import {chassisOf,modelOf,lineup,garageCars,colours,paint} from './motor.js'
import {designFor} from './livery.js'

const {abs,round,sin,cos,min,max,exp,PI}=Math
const wrap=x=>x-2*PI*round(x/(2*PI)),q=x=>round((x||0)*1000)/1000
const fields=['vel','sideVel','rot','steer','pitch','roll','heave']
const range=(n,m)=>Number.isFinite(n)&&abs(n)<=m

export function frameOf(s,now){
  return [round(now),q(clamp(s.d,0,LENGTH)),q(s.l),q(s.vel),q(s.sideVel),q(wrap(s.yaw)),q(s.rot),q(s.steer),q(s.pitch),q(s.roll),q(s.heave),
    q(s.brakeLight||0),(s.wrecked?1:0)|(s.finished?2:0)|(s.reverseLight?4:0),s.ride?.burstMask||0,q(clamp(s.bodyWear||0,0,1))]
}
export function readFrame(a){
  if(!Array.isArray(a)||a.length!==15||!a.every(Number.isFinite))return null
  const [stamp,d,l,vel,sideVel,yaw,rot,steer,pitch,roll,heave,brake,flags,tyres,wear]=a
  if(d<0||d>LENGTH||!range(l,onCircuit?46:6)||!range(vel,140)||!range(sideVel,120)||!range(yaw,3.143)||!range(rot,6)||!range(steer,1.4)||
    !range(pitch,1)||!range(roll,1)||!range(heave,1)||brake<0||brake>1||!Number.isInteger(flags)||flags<0||flags>7||
    !Number.isInteger(tyres)||tyres<0||tyres>15||wear<0||wear>1)return null
  return {stamp,d,l,vel,sideVel,yaw,rot,steer,pitch,roll,heave,brake,tyres,wear,wrecked:!!(flags&1),finished:!!(flags&2),reverse:!!(flags&4)}
}
function advance(p,dt){
  const k=curve(p.d),dx=(cos(p.yaw)*p.vel-sin(p.yaw)*p.sideVel)*dt/max(.75,1-k*p.l)
  p.d=clamp(p.d+dx,0,LENGTH)
  p.l=clamp(p.l+(sin(p.yaw)*p.vel+cos(p.yaw)*p.sideVel)*dt,onCircuit?-44:-4.7,onCircuit?44:4.7)
  p.yaw=wrap(p.yaw+p.rot*dt-k*dx)
}
export class NetCar{
  constructor(row,slot){
    const g=row.g
    this.net=true
    this.owner=row.id
    this.name=row.n
    this.grid=slot+1
    this.garage=g
    this.id=this.carId=chassisOf(g)
    this.variant=modelOf(g)
    this.formula=!!garageCars[g].formula
    this.car=this.formula?garageCars[g]:lineup[this.id]
    this.tint=row.p
    this.design=designFor(row.d)
    this.railPaint=paint(this.tint).toArray()
    this.side=slot%2?1:-1
    this.l=this.side*(onCircuit?GRID_L:1.67)
    this.d=this.before=(2-(slot>>1))*17.5
    this.sign=1
    this.time=this.travel=this.delay=this.repairs=0
    this.phase=slot*2.7
    this.active=true
    this.finished=false
    this.passed=false
    this.lastImpact=null
    this.finishTime=null
    this.assist='tour'
    this.autopilot=true
    this.age=0
    this.last=0
    this.wetness=this.rain=this.cover=0
    resetChassis(this)
  }
  get speed(){return this.vel}
  set speed(v){this.vel=v}
  get kmh(){return abs(this.vel)*3.6}
  get solid(){return !!this.target&&this.age<.6&&!this.finished}
  event(){}
  receive(data,now){
    const p=readFrame(data)
    if(!p||p.stamp<=this.last||this.finished)return false
    this.last=p.stamp
    const late=clamp((now-p.stamp)/1000,0,1.2)
    const jump=!this.target||this.age>1.6||abs(p.d-this.d)>16||abs(p.l-this.l)>(onCircuit?9:4.4)||this.wrecked&&!p.wrecked
    if(!p.finished)advance(p,min(.3,late))
    this.target=p
    this.age=late
    if(jump)for(const k of [...fields,'d','l','yaw'])this[k]=p[k]
    this.brake=this.brakeLight=p.brake
    this.reverseLight=p.reverse?1:0
    this.wrecked=p.wrecked
    this.bodyWear=p.wear
    this.tyres=p.tyres
    for(let i=0;i<4;i++)this.tyreDamage[i]=p.tyres&(1<<i)?1:0
    return true
  }
  step(dt){
    const p=this.target
    this.age+=dt
    if(!p){return}
    // Fade out after a dropout, and stop guessing where the car went.
    this.active=!this.finished&&this.age<2.5
    if(p.finished||this.age>.9)return
    advance(this,dt);advance(p,dt)
    const a=1-exp(-dt*(this.age<.2?14:9))
    for(const k of fields)this[k]+=(p[k]-this[k])*a
    this.d+=(p.d-this.d)*a
    this.l+=(p.l-this.l)*a
    this.yaw=wrap(this.yaw+wrap(p.yaw-this.yaw)*a)
    this.lat=this.vel*sin(this.yaw)+this.sideVel*cos(this.yaw)
    this.travel+=this.vel*dt
    this.frontWheel+=dt*this.vel/.343
    this.rearWheel+=dt*this.vel/.351
  }
}
// One driver as described by another phone: every field is checked.
export const cleanName=n=>String(n??'').replace(/[^\p{L}\p{N} _.'-]/gu,'').trim().slice(0,14)
export function readDriver(r){
  if(!r||typeof r!=='object'||typeof r.id!=='string'||!/^[a-z0-9]{1,16}$/.test(r.id))return null
  return {id:r.id,n:cleanName(r.n)||'Driver',g:Number.isInteger(r.g)&&garageCars[r.g]?r.g:0,p:Number.isInteger(r.p)&&colours[r.p]?r.p:0,d:designFor(r.d)}
}
