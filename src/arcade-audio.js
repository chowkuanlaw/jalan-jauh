// The nitro's rush of air, the sirens, and the little rewards.
import {gapTo} from './route.js'
const go=(p,v,t,k=.06)=>p.setTargetAtTime(v,t,k)
export class ArcadeAudio{
  constructor(ac,out,menu){
    this.ac=ac;this.menu=menu
    const noise=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate),a=noise.getChannelData(0)
    let x=0x2f6e2b1
    for(let i=0;i<a.length;i++){x^=x<<13;x^=x>>>17;x^=x<<5;a[i]=(x|0)/2147483648}
    const jet=ac.createBufferSource(),band=this.band=ac.createBiquadFilter()
    jet.buffer=noise;jet.loop=true;band.type='bandpass';band.Q.value=.7;band.frequency.value=500
    this.jet=ac.createGain();this.jet.gain.value=0
    jet.connect(band);band.connect(this.jet);this.jet.connect(out);jet.start()
    // Two horns, a fourth apart, that swap over and over.
    this.horn=ac.createOscillator();this.horn.type='square'
    const soft=ac.createBiquadFilter();soft.frequency.value=1500
    this.siren=ac.createGain();this.siren.gain.value=0
    this.pan=ac.createStereoPanner()
    this.horn.connect(soft);soft.connect(this.siren);this.siren.connect(this.pan);this.pan.connect(out);this.horn.start()
  }
  blip(from,to,length,level,delay=0){
    const t=this.ac.currentTime+delay,o=this.ac.createOscillator(),g=this.ac.createGain()
    o.type='triangle';o.frequency.setValueAtTime(from,t);o.frequency.exponentialRampToValueAtTime(to,t+length)
    g.gain.setValueAtTime(level,t);g.gain.exponentialRampToValueAtTime(.0008,t+length)
    o.connect(g);g.connect(this.menu);o.start(t);o.stop(t+length+.02)
  }
  event(type,data){
    if(this.ac.state!=='running')return
    if(type==='stunt')this.blip(520+data.combo*90,760+data.combo*130,.13,.16)
    if(type==='bank'){this.blip(880,880,.1,.13);this.blip(1318,1318,.22,.13,.09)}
    if(type==='comboLost')this.blip(300,120,.28,.2)
    if(type==='nitro'&&data)this.blip(180,720,.34,.17)
    if(type==='police'&&data==='heat')for(const i of [0,1,2])this.blip(660,660,.09,.16,i*.13)
    if(type==='chaseEnd')data==='escaped'?[523,659,784,1046].forEach((f,i)=>this.blip(f,f,.2,.17,i*.11)):[392,330,262].forEach((f,i)=>this.blip(f,f*.97,.3,.2,i*.2))
  }
  update(s){
    const t=this.ac.currentTime,on=s.nitroOn||0
    go(this.jet.gain,on*.34,t);go(this.band.frequency,420+on*1500+(s.nitro||0)*500,t,.12)
    let near=1e9,car=null
    for(const c of s.police?.cops??[])if(!c.parked&&!c.wrecked){const g=Math.abs(gapTo(c.d,s.d));if(g<near){near=g;car=c}}
    const live=car&&!s.finished
    go(this.siren.gain,live?.085/(1+(near/38)**1.5):0,t,.1)
    if(!live)return
    const closing=Math.max(-40,Math.min(40,(car.vel-s.vel)*Math.sign(s.d-car.d||1)))
    go(this.horn.frequency,(Math.floor(s.time*2.2)%2?620:465)*(1+closing/343),t,.012)
    go(this.pan.pan,Math.max(-.7,Math.min(.7,(car.l-s.l)*.2)),t)
  }
}
