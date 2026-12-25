// From the chequered line to the result page: the finish sign over the last
// kilometre, the big place as the car rolls out, and then the final order.
import {LENGTH,laps,clamp,timeStr} from './route.js'
import {onCircuit} from './venue.js'
import {coast,raceAfterFinish,raceOver} from './race.js'
import {icon} from './icons.js'

export const ordinals=['st','nd','rd','th','th','th']
export const ROLL=3.2
// In front of the car and to one side, looking back at the line.
const view={azimuth:-2.55,pitch:.07,radius:9.5,height:1.1,fov:50,shift:0,finish:true}
// Metres all the way in, in steps of ten until the last hundred.
const metres=(m,imperial)=>{const v=imperial?m*1.09361:m;return Math.round(v>100?Math.round(v/10)*10:v)+(imperial?' yd':' m')}
// What the sign says, or nothing while the finish is still far off.
export function finishText(s,imperial){
  const r=s.race
  if(!s.competing||!s.started||s.finished||!r)return null
  const left=Math.max(0,LENGTH-s.d),last=onCircuit&&laps>1&&s.sector===laps-1&&s.lastGate>0
  const near=left<=1000?'Finish in '+metres(left,imperial):''
  const first=r.order[0].finishTime,wait=r.room&&first!=null?Math.max(0,Math.ceil(r.closes-r.elapsed)):null
  if(!last&&!near&&wait==null)return null
  return {main:last?'Final lap':near||'Race closing',note:wait!=null?'Race closes in '+Math.floor(wait/60)+':'+String(wait%60).padStart(2,'0'):last?near:''}
}
export class Finish{
  left=0
  next=0
  constructor(app){
    this.app=app
    this.sign=document.createElement('div')
    this.sign.id='finishSign';this.sign.hidden=true;this.sign.setAttribute('role','status')
    this.sign.innerHTML='<b>'+icon('chequers',22)+'<span></span></b><small></small>'
    app.hud.root.append(this.sign)
    this.flag=document.createElement('div')
    this.flag.id='crossed';this.flag.hidden=true;this.flag.setAttribute('role','status')
    this.flag.innerHTML='<div><p>Finish</p><strong></strong><span></span></div>'
    document.getElementById('crossed')?.remove()
    app.hud.root.after(this.flag)
  }
  get rolling(){return this.left>0}
  get orbit(){return this.rolling?view:null}
  // The others drive on to the line behind the result page.
  get waiting(){
    const s=this.app.state,page=this.app.menu.page
    return s.competing&&s.finished&&!!s.race&&(this.rolling&&!page||!raceOver(s)&&(page==='finish'||page==='splits'))
  }
  begin(){
    this.left=ROLL
    this.place=''
    this.sign.hidden=true
    document.body.classList.add('rollOut')
    this.banner()
    this.app.invalidate()
  }
  cancel(){
    this.left=0
    this.sign.hidden=this.flag.hidden=true
    document.body.classList.remove('rollOut')
  }
  banner(){
    const s=this.app.state,r=s.race,key=r.player.out?'out':String(r.place)
    this.flag.hidden=!!this.app.menu.page
    if(key===this.place)return
    this.place=key
    const [title,big,time]=this.flag.firstChild.children
    title.textContent=r.player.out?'Time is up':'Finish'
    big.innerHTML=r.player.out?'<i>Out</i>':r.place+'<i>'+ordinals[r.place-1]+'</i>'
    time.textContent=r.player.out?'':timeStr(s.timing)
  }
  // One frame after the line. A room moves its own cars on.
  tick(seconds){
    const a=this.app,s=a.state,dt=clamp(seconds,0,.1)
    if(!s.competing||!s.finished||!s.race)return
    if(this.rolling)coast(s,dt)
    if(!a.room.racing){
      // Nobody needs to watch the last cars in real time.
      const pace=this.rolling?1:3
      for(let t=dt*pace;t>1e-4;t-=1/60)raceAfterFinish(s,Math.min(t,1/60))
    }
    if(this.rolling){
      this.left-=dt
      this.banner()
      if(this.left<=0){this.cancel();a.menu.show('finish')}
    }else if((this.next-=dt)<=0||raceOver(s)){this.next=.2;a.menu.refreshResult()}
  }
  show(s){
    const t=finishText(s,this.app.prefs.imperial)
    this.sign.hidden=!t
    if(!t)return
    const [b,small]=this.sign.children
    if(b.lastChild.textContent!==t.main)b.lastChild.textContent=t.main
    if(small.textContent!==t.note)small.textContent=t.note
    small.hidden=!t.note
  }
}
