// Ringgit, cars, upgrades and the challenge of the day. Kept on this device.
import {garageCars,chassisOf} from './motor.js'
import {prices,starters,priceOf} from './prices.js'
const {min,max,round,floor}=Math
const key='jalan-jauh-garage-1'

export {prices,starters,priceOf}
export const parts=[
  {id:'engine',name:'Engine',help:'More power and a higher top speed'},
  {id:'tyres',name:'Tyres',help:'More grip in every bend'},
  {id:'brakes',name:'Brakes',help:'Stops in a shorter distance'},
  {id:'nitro',name:'Nitro',help:'A stronger push that lasts longer'}
]
export const MAX_LEVEL=3
const steps=[4000,9000,18000]
// A part costs more on a dearer car.
export const partPrice=(car,level)=>level>=MAX_LEVEL?0:round(steps[level]*(1+min(1,priceOf(car)/250000))/500)*500
const none=()=>[0,0,0,0]
const whole=(v,hi)=>Number.isInteger(v)?max(0,min(hi,v)):0

// The driven car after its upgrades, or null for a standard one.
export function buildOf(car,levels){
  if(!levels||!levels.some(Boolean))return null
  const base=garageCars[car].formula?garageCars[car]:garageCars[chassisOf(car)],[e,t,b,n]=levels
  return {car:{...base,power:round(base.power*(1+.07*e)),speed:base.speed*(1+.02*e),grip:base.grip*(1+.025*t)},
    brakes:1+.05*b,nitro:1+.13*n,bottle:1+.12*n,levels:[...levels]}
}

const today=(now=new Date())=>now.getFullYear()+'-'+(now.getMonth()+1)+'-'+now.getDate()
export const challenges=[
  {id:'near',goal:15,text:'Make 15 near misses'},
  {id:'drift',goal:2500,text:'Score 2,500 points from drifting'},
  {id:'pass',goal:30,text:'Overtake 30 cars'},
  {id:'escape',goal:1,text:'Escape the police'},
  {id:'win',goal:1,text:'Win a race on Medium or Hard'},
  {id:'takedown',goal:3,text:'Knock out 3 police cars'},
  {id:'bank',goal:3000,text:'Bank 3,000 stunt points in one combo',peak:true}
]
export const DAILY=5000
export function challengeOf(day){
  let h=7
  for(const c of day)h=(h*31+c.charCodeAt(0))>>>0
  return challenges[h%challenges.length]
}

export class Wallet{
  constructor(offline=false,used=null){
    this.offline=offline
    let data=null
    if(!offline)try{data=JSON.parse(localStorage.getItem(key))}catch{}
    this.ringgit=whole(data?.ringgit,1e9)
    this.owned=new Set(starters)
    if(Array.isArray(data?.owned))for(const i of data.owned)if(garageCars[i])this.owned.add(i)
    // Whatever someone already drove before cars had prices stays theirs.
    if(!data&&garageCars[used])this.owned.add(used)
    this.levels=garageCars.map((_,i)=>none().map((_,k)=>whole(data?.levels?.[i]?.[k],MAX_LEVEL)))
    this.day=typeof data?.day==='string'?data.day:'';this.done=whole(data?.done,1e9)
    this.claimed=!!data?.claimed
    if(!data)this.save()
    this.roll()
  }
  save(){
    if(this.offline)return
    try{localStorage.setItem(key,JSON.stringify({ringgit:this.ringgit,owned:[...this.owned],levels:this.levels,day:this.day,done:this.done,claimed:this.claimed}))}catch{}
  }
  roll(now){
    const day=today(now)
    if(day!==this.day){this.day=day;this.done=0;this.claimed=false}
    return this.challenge=challengeOf(day)
  }
  owns(car){return this.offline||this.owned.has(car)}
  earn(amount){const n=max(0,round(amount));this.ringgit+=n;this.save();return n}
  buyCar(car){
    const cost=priceOf(car)
    if(!garageCars[car]||this.owned.has(car)||this.ringgit<cost)return false
    this.ringgit-=cost;this.owned.add(car);this.save();return true
  }
  buyPart(car,part){
    const level=this.levels[car]?.[part]
    if(level==null||level>=MAX_LEVEL||!this.owned.has(car))return false
    const cost=partPrice(car,level)
    if(this.ringgit<cost)return false
    this.ringgit-=cost;this.levels[car][part]++;this.save();return true
  }
  // Returns the prize the moment today's challenge is met.
  progress(id,amount=1){
    const c=this.roll()
    if(this.claimed||c.id!==id)return 0
    this.done=c.peak?max(this.done,floor(amount)):this.done+floor(amount)
    if(this.done>=c.goal){this.claimed=true;this.ringgit+=DAILY;this.save();return DAILY}
    this.save()
    return 0
  }
}
// What a finished race pays: by place, difficulty and distance.
export function racePrize(place,difficulty,metres,out=false){
  if(out)return 0
  const share=[1,.6,.4,.25,.18,.12][place-1]??.1
  return round((2500+min(26000,metres)*.55)*[.7,1,1.7][difficulty]*share/50)*50
}
export const stuntPay=points=>round(points*.2)
export const money=n=>'RM '+Math.round(n).toLocaleString('en-US')
