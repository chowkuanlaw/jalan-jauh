import {difficultyNames,savedDifficulty} from './difficulty.js'
import {profiles,pixelBudget} from './fidelity.js'
import {showPlates} from './plates.js'
import {warmDevice,loaderProgress} from './warmup.js'
import {Journey} from './journey.js'
import {Finish} from './finish.js'
import {RaceStart,redLights,showCount} from './countdown.js'
import {FramePacer,frameRates} from './pacing.js'
import {nextScale,resolutionPlan,WorkTimer} from './driving-resolution.js'
import {stillSamples} from './lens.js'
import {impactRate,captureImpact,wreckDuration} from './incident.js'
import {designFor,normalizedPaint} from './livery.js'
import {SectorBook} from './sectors.js'
import {Trial} from './trial.js'
import {climate} from './climate.js'
import {onCircuit,onCity,lapChoices} from './venue.js'
import {Drive,TICK} from './drive.js'
import {garageCars,chassisOf,colours,paint} from './motor.js'
import {clamp,tunnelShade,sections,sprints,LENGTH,FINISH,ORIGIN,STAGE} from './route.js'
import {Input} from './input.js'
import {HUD} from './hud.js'
import {Menu} from './menu.js'
import {Duo} from './duo.js'
import {Room,roomCode} from './room.js'
import {AudioDirector,tracks} from './audio.js'
import {ArcadeHud} from './arcade-hud.js'
import {DAILY,Wallet,buildOf,money,racePrize,starters,stuntPay} from './economy.js'
import {chasePay} from './police.js'

const params=new URLSearchParams(location.search)
const staging=params.get('test')==='1'
const canvas=document.getElementById('world')
const loader=document.getElementById('load')
const saveKey='jalan-jauh-1'
function settings(){
  const p={
    sky:0,weather:0,layout:0,difficulty:0,camera:0,car:3,assist:0,gearbox:0,quality:0,dynamic:true,frameLimit:0,traffic:true,hands:true,imperial:false,vibration:false,cinematic:!matchMedia('(prefers-reduced-motion: reduce)').matches,motion:!matchMedia('(prefers-reduced-motion: reduce)').matches,
    steering:0,reach:1,controlSize:1,contrast:1,leftPedals:false,
    muted:false,laps:0,sprint:0,litar:0,bestLap:0,kota:0,bestLapKota:0,track:0,rival:0,sfx:.8,music:.38,fps:false,best:0,paints:garageCars.map(c=>c.tint),designs:garageCars.map(()=>designFor())
  }
  if(staging)return p
  p.fresh=true
  let data
  try{data=JSON.parse(localStorage.getItem(saveKey))}catch{}
  if(!data)return p
  delete p.fresh
  const caps={steering:1,reach:2,controlSize:2,contrast:2,layout:1,sky:2,weather:3,car:garageCars.length-1,assist:1,gearbox:1,camera:4,quality:profiles.length-1,frameLimit:2,rival:2,track:tracks.length-1,laps:lapChoices.length-1,sprint:4}
  for(const key in p){
    if(key==='difficulty'){p.difficulty=savedDifficulty(data.difficulty);continue}
    const value=data[key]
    if(typeof value==='boolean'&&typeof p[key]==='boolean')p[key]=value
    if(typeof p[key]==='number'&&Number.isFinite(value)){
      if(key in caps)p[key]=clamp(Math.round(value),0,caps[key])
      else p[key]=clamp(value,0,['best','litar','bestLap','kota','bestLapKota'].includes(key)?1e6:1)
    }
  }
  p.paints=p.paints.map((col,i)=>normalizedPaint(colours,col,data.paints?.[i]))
  p.designs=garageCars.map((_,i)=>designFor(data.designs?.[i]))
  return p
}
function fatal(e){
  console.error(e)
  loader.hidden=false;loader.className='error'
  document.getElementById('loadMessage').textContent=/webgl|context/i.test(e?.message)?
    'WebGL 2 is unavailable. Enable graphics acceleration in your browser and refresh this page.':
    'The game could not load. '+(e?.message||'Please check the game files and refresh.')
}
export class Strada {
  constructor(){
    this.prefs=settings()
    // Cars from before they had prices stay with their driver.
    this.wallet=new Wallet(staging,this.prefs.fresh?null:this.prefs.car)
    delete this.prefs.fresh
    if(!this.wallet.owns(this.prefs.car))this.prefs.car=starters.at(-1)
    const sprint=Number(params.get('sprint')??NaN)
    if(sprints[sprint])this.prefs.sprint=sprint
    const level=difficultyNames.findIndex(name=>name.toLowerCase()===params.get('difficulty'))
    if(params.get('mode')==='race'&&level>=0)this.prefs.difficulty=level
    const asked=lapChoices.indexOf(Number(params.get('laps')))
    if(asked>=0)this.prefs.laps=asked
    this.pacer=new FramePacer()
    this.hud=new HUD(name=>this.action(name))
    this.arcade=new ArcadeHud(this.hud)
    this.state=new Drive((type,data)=>this.event(type,data))
    this.trial=new Trial()
    this.sectors=new SectorBook(staging)
    this.journey=new Journey(staging||onCircuit)
    this.audio=new AudioDirector(this.prefs)
    this.audio.onTrack=id=>{
      this.save()
      if(!this.menu.page)this.hud.toast('Now playing   /   '+tracks[id],3)
    }
    this.input=new Input(this)
    this.menu=new Menu(this)
    this.duo=new Duo(this,staging)
    this.room=new Room(this,staging)
    this.hideHud=false
    this.record=false
    this.fps=0
    this.reducedMotion=matchMedia('(prefers-reduced-motion: reduce)')
    this.finish=new Finish(this)
    this.launch=new RaceStart();this.still=true;this.turning=false;this.samples=0;this.saving=false
    this.step=0
    this.last=0;this.lastDraw=0;this.autoScale=.88;this.cooldown=0
    this.resetStats()
    this.frame=this.frame.bind(this)
    this.dirty=true
  }
  async prepare(){
    const ready=onCircuit?'Ready at Litar Sepang':'Ready at Tasik Kenyir'
    const report=loaderProgress(loader,document.getElementById('loadMessage'),!!window.__stradaFiles)
    report(0,'Opening the route')
    const {CircuitRenderer,Renderer}=await (onCircuit?import('./circuit.js'):import('./renderer.js'))
    const game=this.game=new (CircuitRenderer??Renderer)(canvas,v=>report(.54*v,v<.49?'Loading the landscape':'Preparing the road'))
    await Promise.all([game.prepare(this.prefs.quality,()=>{game.force=true;this.invalidate()}),this.trial.prepare(this.best,staging)])
    this.hud.chart.attach(game)
    this.workTimer=new WorkTimer(game.r.getContext())
    const sample=this.audio.surfaceMaps(game.rig.u,game.r,game.funivia?.run)
      .then(()=>{this.state.sampleWater=game.trails.sample=this.audio.sonic.water})
    // The landing page links straight to a car or a stage.
    let car=garageCars[Number(params.get('car')??NaN)]?Number(params.get('car')):this.prefs.car
    // Any car may be driven in a room, where all of them are standard.
    if(!this.wallet.owns(car)&&!params.has('room')){
      const name=garageCars[car].name
      car=this.prefs.car
      setTimeout(()=>this.hud.toast(name+' is still at the dealer. See Change car.',5),900)
    }
    if(car)await this.select(car)
    else{this.prefs.car=0;this.applyDesign()}
    this.applyPrefs()
    this.state.reset()
    this.journey.begin(this.state)
    report(.55,'Preparing the light')
    await Promise.all([sample,warmDevice(game,(v,stage)=>report(.55+.4*v,stage),this.prefs.camera===4)])
    report(.97,ready)
    game.draw(this.state,0,null,true)
    this.samples=1;this.dirty=false
    this.hud.update(this.state,performance.now(),0)
    report(1,ready)
    this.hud.root.hidden=staging&&!params.has('hud')
    if(staging)loader.hidden=true
    else{
      loader.classList.add('done')
      setTimeout(()=>loader.hidden=true,470)
    }
    this.ready=true
    this.duo.ready()
    if(!staging){
      const mode=params.get('mode')
      const room=params.get('room')
      if(params.has('lobby'))this.menu.show('lobby')
      if(room){
        this.menu.show('lobby')
        if(room==='quick')this.room.quick()
        else if(room==='new')this.room.act('create')
        else if(roomCode(room))this.room.enter(roomCode(room),false)
      }else if(mode==='race'||mode==='trial')this.restart(0,mode)
      else if(mode==='chase')this.startChase(Number(params.get('stage'))*STAGE||0)
      else if(!onCircuit&&/^[1-5]$/.test(params.get('stage')??''))this.restart(Number(params.get('stage'))*STAGE,'drive')
    }
    if(staging||import.meta.env.DEV||params.has('diagnostics')){
      Object.assign(window,{game,state:this.state,app:this,ready:true})
      if(staging)this.installStudio()
    }
    if(!staging)requestAnimationFrame(this.frame)
    const checkpoint=()=>this.state.pair?this.duo.checkpoint():this.journey.checkpoint(this.state,true)
    addEventListener('pagehide',checkpoint)
    addEventListener('resize',()=>{this.plan=null;this.quality();game.resize();this.invalidate()})
    document.addEventListener('fullscreenchange',()=>{
      if(this.menu.page==='settings')this.menu.build()
    })
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden)checkpoint()
      if(document.hidden&&this.state.started&&!this.menu.page&&!staging)this.menu.show('pause')
      this.audio.sleep(document.hidden)
      this.last=0
      this.clearInput()
      this.invalidate()
    })
    canvas.addEventListener('webglcontextlost',event=>{
      event.preventDefault()
      this.lost=true
      this.audio.sleep(true)
      if(!this.menu.page)this.menu.show('pause')
      loader.hidden=false;loader.className='error'
      document.getElementById('loadMessage').textContent='Graphics paused. Waiting for the browser to restore WebGL.'
    })
    canvas.addEventListener('webglcontextrestored',()=>{
      game.force=true
      this.workTimer=new WorkTimer(game.r.getContext())
      this.lost=false;this.last=0
      this.audio.sleep(false)
      loader.hidden=true
      this.invalidate()
    })
  }
  // The best complete run here, kept apart for the road and the circuit.
  get best(){return this.prefs[onCity?'kota':onCircuit?'litar':'best']}
  set best(v){this.prefs[onCity?'kota':onCircuit?'litar':'best']=v}
  get lapRecord(){return this.prefs[onCity?'bestLapKota':'bestLap']}
  set lapRecord(v){this.prefs[onCity?'bestLapKota':'bestLap']=v}
  installStudio(){
    const g=this.game,s=this.state
    g.scale=1;g.nature.density=1;g.resize()
    window.show=(d=0,style='afternoon',view=0,orb=null,l=-1.38)=>{
      s.select(g.car.data.id,s.garage)
      s.weather=g.rig.weather
      s.reset(d);s.l=l;s.lamps=tunnelShade(d)
      g.rig.style=style;g.camIndex=view
      this.hud.updatePrefs({...this.prefs,camera:view})
      g.force=true
      g.draw(s,0,orb)
      g.draw(s,0,orb)
      for(let i=1;i<Math.min(8,Number(params.get('samples')));i++)g.refine(s,i)
      this.hud.nextMap=0
      if(!this.hud.root.hidden)this.hud.update(s,performance.now(),0)
    }
    window.show()
  }
  save(){
    if(!staging)try{localStorage.setItem(saveKey,JSON.stringify({...this.prefs,difficulty:difficultyNames[this.prefs.difficulty]}))}catch{}
  }
  invalidate(){this.dirty=true}
  clearInput(){this.pacer.reset();this.input.clear();this.state.request=0;this.step=0;this.last=0;this.resetStats()}
  resetStats(){this.stats={start:0,count:0,steady:0,seconds:0,fast:0,lag:0}}
  restart(distance=0,mode=this.state.mode){
    this.finish.cancel()
    this.state.difficulty=this.room.active?this.room.setup.difficulty:this.prefs.difficulty
    this.state.laps=lapChoices[this.room.active?this.room.setup.laps:this.prefs.laps]
    this.state.sprint=this.room.active?0:this.prefs.sprint
    this.prize=null
    this.tuneCar(mode)
    this.state.reset(distance,mode)
    if(mode==='race'&&!this.room.active)this.launch.arm()
    else this.launch.cancel()
    if(mode==='race'&&this.state.formula)this.game.lightModels(this.state.traffic.map(t=>t.garage).filter(g=>g!=null))
    this.journey.begin(this.state)
    this.trial.start(this.state)
    this.sectors.result=null
    this.record=false
    this.game.crashes.reset()
    this.hud.peer('')
    this.hud.expire(Infinity)
    this.game.trails.reset()
    this.game.leaves.reset()
    this.game.cockpit.repair?.()
    this.game.force=true
    this.hud.nextMap=0
    this.audio.bird=3
    this.menu.close()
    this.applyPrefs()
  }
  // Upgrades count everywhere except against other people and the clock.
  tuneCar(mode=this.state.mode){
    this.state.build=this.room?.active||mode==='trial'||this.state.pair?null:buildOf(this.state.garage,this.wallet.levels[this.state.garage])
  }
  startChase(d=this.state.d){
    this.restart(onCircuit?120:clamp(d,900,LENGTH-9000),'chase')
    this.arcade.stunt('Lose the polis','','Stay out of sight to escape',false,4)
  }
  pay(amount){
    if(staging||!(amount>0))return 0
    this.arcade.paid()
    return this.wallet.earn(amount)
  }
  challenge(id,amount){
    if(staging)return
    if(this.wallet.progress(id,amount)){
      this.arcade.paid()
      this.arcade.stunt('Daily challenge done','+'+money(DAILY),this.wallet.challenge.text,false,3.4)
    }
  }
  async select(id){
    if(!this.wallet.owns(id)&&!this.room.active){this.hud.toast('Buy this car first');return}
    if(id===this.state.garage||(this.state.competing||this.state.racing)&&this.state.started)return
    await this.game.changeCar(id,this.prefs.paints[id])
    this.state.select(chassisOf(id),id)
    if(this.wallet.owns(id))this.prefs.car=id
    this.tuneCar()
    this.applyDesign()
    this.save()
    this.invalidate()
  }
  applyDesign(){
    const id=this.state.garage
    this.game.car.setPaint(this.prefs.paints[id])
    this.state.railPaint=paint(this.prefs.paints[id]).toArray()
    this.game.car.setDesign(this.prefs.designs[id])
  }
  setPaint(){
    this.applyDesign()
    this.save()
    this.invalidate()
  }
  quality(){
    const g=this.game,q=this.prefs.quality
    const rate=frameRates[this.prefs.frameLimit]||60
    if(!this.plan||q!==this.plan.profile||rate!==this.plan.rate){
      g.images?.select(q)
      this.plan=resolutionPlan(profiles[q],g.canvas.clientWidth,g.canvas.clientHeight,devicePixelRatio,rate)
      Object.assign(this.plan,{profile:q,rate})
      this.autoScale=this.plan.initial
      this.cooldown=0
    }
    const {view,scale,mirrorScale,driving}=pixelBudget(q,this.autoScale,this.still&&!this.turning,this.prefs.dynamic)
    if(g.view!==view||g.scale!==scale||g.mirrorScale!==mirrorScale||g.adaptive!==driving){
      this.workTimer?.reset()
      g.setFidelity(view,scale,mirrorScale,driving)
    }
  }
  applyPrefs(){
    const p=this.prefs,g=this.game,s=this.state
    const light=this.room.active&&this.room.setup||s.pair&&this.duo.setup||p
    const style=['journey','afternoon','sunset'][light.sky]
    if(g.rig.style!==style||g.rig.weather!==light.weather)g.force=true
    s.weather=g.rig.weather=light.weather
    climate(s,light.weather,s.d)
    g.rig.style=style
    g.camIndex=p.camera;g.motion=p.motion
    if(s.pair||this.room.active||!p.cinematic||this.reducedMotion.matches)s.incident=null
    g.cockpit.imperial=!!p.imperial
    g.cockpit.hands=p.hands
    this.quality()
    s.assist=p.assist?'sport':'tour'
    s.manual=p.gearbox===1
    if(!s.manual)s.request=0
    if(!s.competing)s.difficulty=p.difficulty
    s.trafficEnabled=(p.traffic||s.chasing)&&!s.racing&&!s.competing&&!s.pair
    s.updateTraffic(0)
    this.trial.show(s,p.rival)
    this.audio.apply()
    this.tuneCar()
    this.hud.bestLap=this.lapRecord
    this.hud.updatePrefs(p)
    this.hud.nextMap=0
    this.save()
    this.invalidate()
  }
  async fullscreen(){
    try{
      if(document.fullscreenElement)await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    }catch{this.hud.toast('Fullscreen is unavailable in this browser')}
    this.invalidate()
  }
  async photo(){
    if(this.saving||this.lost||this.menu.page!=='photo')return
    const {state:s,game:g}=this
    const orbit=this.menu.orbit
    const button=this.menu.root.querySelector('[data-action="download"]')
    const label=button?.innerHTML
    const name=(onCircuit?'Litar Sepang':sections[Math.min(5,s.sector)].name)
    const pixels=matchMedia('(pointer:coarse)').matches?2073600:3686400
    this.saving=true
    if(button){button.disabled=true;button.textContent='Exposing…'}
    try{
      g.resize(pixels)
      g.draw(s,s.time,{...orbit},true)
      // One GPU submission per refresh keeps large captures responsive.
      for(let i=1;i<stillSamples(orbit,true);i++){
        await new Promise(resolve=>requestAnimationFrame(resolve))
        if(this.lost||this.menu.page!=='photo'||this.menu.orbit!==orbit||g.force)return
        g.refine(s,i)
      }
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
      if(!blob)throw new Error('Empty image')
      const a=document.createElement('a')
      a.href=URL.createObjectURL(blob)
      a.download='Jalan Jauh - '+name+' - '+Date.now()+'.png'
      a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),3000)
    }catch(error){
      console.warn('Photo unavailable',error)
      this.hud.toast('Could not save this photo')
    }finally{
      if(button){button.disabled=false;button.innerHTML=label}
      this.saving=false
      if(!this.lost)g.resize()
      this.invalidate()
    }
  }
  // Back to the lobby. A free drive is saved on the way out, so it can be
  // picked up again from Saved drive. Events and private drives ask first.
  leave(){
    if(this.state.pair)this.duo.disconnect()
    if(this.room.active)this.room.say({ev:'bye',h:this.room.host?1:0})
    location.assign('./')
  }
  toggleMic(){
    const v=this.room.voice
    if(!v.on)return
    v.mute()
    this.audio.cue('tap')
    if(this.menu.page)this.menu.build()
    else this.hud.toast(v.muted?'Microphone muted':'Microphone on',1.5)
  }
  action(name){
    if(!this.ready||this.menu.page)return
    const s=this.state,p=this.prefs
    if(name==='pause'||name==='photo'){
      this.audio.cue('confirm')
      this.menu.show(name)
    }
    if(name==='home'){
      this.menu.show('pause')
      this.menu.go('home')
      return
    }
    if(name==='mic')this.toggleMic()
    if(name==='sound'){
      p.muted=!p.muted
      this.applyPrefs()
      this.audio.cue('tap')
    }
    if(name==='hud'){
      this.hideHud=!this.hideHud
      this.hud.root.hidden=this.hideHud
      this.hud.nextMap=0
    }
    if(name==='recover')s.recover()
    if(name==='upshift'||name==='downshift')s.paddle(name==='upshift'?1:-1)
    if(name==='pilot'){
      if(s.competing)this.hud.toast('Cruise is off during races')
      else if(s.racing)this.hud.toast('Cruise is off during time trials')
      else if(s.chasing)this.hud.toast('No cruise with the polis behind you')
      else s.toggleCruise()
    }
    if(name==='camera'){
      if(s.wrecked&&s.incident){s.incident=null;this.invalidate();return}
      p.camera=(p.camera+1)%5
      this.applyPrefs()
    }
    if(name==='next'){
      p.muted=false
      if(!p.music)p.music=.38
      this.audio.switchTrack((p.track+1)%tracks.length)
      this.applyPrefs()
    }
    if(name==='full')this.fullscreen()
    this.invalidate()
  }
  event(type,data){
    const {state:s,hud,game:g}=this
    this.audio.cue(type,data)
    if(type==='stunt'){
      this.arcade.stunt(data.label,'+'+data.points,data.combo>1?'Combo ×'+data.combo:'')
      if(['near','pass','takedown'].includes(data.kind))this.challenge(data.kind,1)
      if(data.kind==='drift')this.challenge('drift',data.points)
      return
    }
    if(type==='bank'){
      const won=this.pay(stuntPay(data))
      if(won)this.arcade.stunt('Banked '+data.toLocaleString('en-US'),'+'+money(won),'',false,1.7)
      this.challenge('bank',data)
      return
    }
    if(type==='comboLost'){this.arcade.stunt('Combo lost','−'+data.toLocaleString('en-US'),'',true);return}
    if(type==='police'){
      const word={unit:'Polis unit joining',heat:'Wanted level '+s.police.heat,roadblock:'Roadblock ahead'}[data]
      if(word)this.arcade.stunt(word,'',data==='roadblock'?'Find the gap':'',data!=='unit',2)
      return
    }
    if(type==='chaseEnd'){
      this.prize=this.pay(chasePay(s.police))
      if(data==='escaped')this.challenge('escape',1)
      this.menu.show('chaseEnd')
      return
    }
    if(type==='nitro')return
    if(type==='blowout')this.input.feedback.blowout()
    if(type==='impact'){
      hud.expire(Infinity)
      if(data.critical)s.incident=captureImpact(s,data,!s.pair&&!this.room.active&&this.prefs.cinematic&&!this.reducedMotion.matches)
      this.input.feedback.impact(data)
      g.crashes.impact(data)
      g.cockpit.impact?.(data)
      if(data.penalty>0)hud.toast('Impact   +'+data.penalty+' s',1.45)
    }
    if(type==='recover'){
      this.input.feedback.stop()
      g.crashes.reset(s)
      g.trails.reset()
      g.leaves.reset()
      g.cockpit.repair?.()
      g.force=true
      hud.toast(data?.penalty?'Car repaired   +'+data.penalty+' s':'Car repaired',1.55)
    }
    if(type==='shiftLimit')hud.toast('Too fast for that gear',1.18)
    if(type==='pilot')this.audio.cue(data?'confirm':'back')
    if(onCircuit&&(type==='split'||type==='finish'))this.lapDone(s)
    if(type==='split')hud.toast(this.sectors.notice(s,this.trial,this.prefs.rival)+(this.newBest?'   Best lap':''),3)
    if(type==='finish'){
      if(s.pair){this.menu.show('duoFinish');return}
      if(s.racing&&s.valid&&(!this.best||s.timing<this.best)){
        this.record=true;this.best=s.timing;this.save()
      }
      this.journey.finish(s)
      this.sectors.finish(s,this.trial,this.prefs.rival)
      this.trial.finish(s,this.record,!staging)
      if(s.competing){
        const r=s.race
        if(!r.room){
          this.prize=this.pay(racePrize(r.place,r.difficulty,FINISH-ORIGIN,r.player.out))
          if(r.place===1&&!r.player.out&&r.difficulty>0)this.challenge('win',1)
        }
        this.finish.begin()
      }
      else this.menu.show('finish')
    }
  }
  lapDone(s){
    const time=s.sectorTimes.at(-1),best=this.lapRecord
    this.newBest=!staging&&time>30&&(!best||time<best)&&(s.entry===0||s.sectorTimes.length>1)
    if(this.newBest){this.lapRecord=time;this.save()}
    this.hud.bestLap=this.lapRecord
  }
  measure(now,dt){
    const f=this.stats
    const target=frameRates[this.prefs.frameLimit]||60
    if(!f.start){f.start=now;return}
    f.count++
    // Include every interval in displayed FPS. Use only normal frame
    // intervals to decide whether fewer shaded pixels would actually help.
    if(dt>0&&dt<.157){
      f.steady++;f.seconds+=dt
      if(dt*target>1.32)f.lag++
      if(dt*target<1.08)f.fast++
    }
    const elapsed=now-f.start
    if(elapsed<1160)return
    this.fps=1000*f.count/elapsed
    if(this.prefs.dynamic&&now>this.cooldown&&f.seconds>.59){
      const next=nextScale(this.autoScale,this.plan,f,target,this.workTimer.cost())
      if(next!==this.autoScale){
        this.cooldown=now+(next>this.autoScale?3390:1060)
        this.autoScale=next
        this.quality()
      }
    }
    this.resetStats()
  }
  frame(now){
    requestAnimationFrame(this.frame)
    if(document.hidden||this.lost||this.saving)return
    const s=this.state,g=this.game
    const seconds=this.last?(now-this.last)*.001:0
    this.last=now
    const input=this.input.read()
    if(s.pair)this.duo.tickGate()
    this.room.gate()
    if(!this.room.active&&!s.pair){
      if(!this.menu.page&&this.launch.tick(seconds)){
        s.started=true
        s.event('start')
        this.step=0
        this.dirty=true
      }
      showCount(document.getElementById('duoCount'),this.menu.page?'':this.launch.text,this.audio)
    }
    if(onCircuit){
      const lights=this.menu.page?0:redLights(document.getElementById('duoCount').textContent)
      if(lights!==g.redLights){g.redLights=lights;this.dirty=true}
    }
    // A shared race never waits for one driver's menu.
    const live=this.room.racing
    if(live&&this.menu.page)for(const k of ['throttle','turn','brake','hand','nitro'])input[k]=0
    if(g.look.update(input,seconds,!!this.menu.page,this.reducedMotion.matches))this.invalidate()
    const parked=!s.pair&&!s.time&&!s.started&&!s.autopilot&&s.rain<.01&&
      !input.brake&&!input.hand&&!input.throttle&&!input.turn
    const after=this.finish.waiting
    const still=!!this.menu.page&&!live&&!after||parked&&!live||this.duo.locked||this.room.locked||this.launch.locked
    // The garage car turns at the driving resolution, then sharpens at rest.
    const turning=still&&this.menu.turn(seconds)
    if(turning)this.dirty=true
    if(this.still!==still||this.turning!==turning){
      this.still=still
      this.turning=turning
      this.dirty=true
      this.fps=0
      this.resetStats()
      this.quality()
    }
    if(!still){
      this.step+=clamp(seconds,0,.1)
      if(live)this.room.sync()
      while(this.step>=TICK&&!s.finished){
        const budget=TICK/impactRate(s)
        if(this.step<budget)break
        this.step-=budget
        s.tick(input)
        this.input.feedback.sample(s,TICK)
        if(s.racing)this.trial.tick(s)
        if(s.wrecked&&s.wreckTime>wreckDuration)s.recover()
      }
      if(live)this.room.after(seconds)
      if(s.finished&&s.competing)this.finish.tick(seconds)
      this.journey.checkpoint(s)
      this.input.feedback.flush(now)
      if(s.racing&&!s.finished)this.trial.show(s,this.prefs.rival)
      const active=!!s.pair||live||after||s.wrecked||s.autopilot||Math.abs(s.vel)>.12||s.idle<1.6||(s.racing||s.competing||s.chasing)&&s.started
      if(!active&&!this.dirty&&now-this.lastDraw<65)return
      if(!this.pacer.present(now,frameRates[this.prefs.frameLimit],this.dirty||s.finished))return
      if(active)this.measure(now,(now-this.lastDraw)*.001)
      else{this.fps=0;this.resetStats()}
      this.audio.update(s)
      if(!this.hud.root.hidden){
        if(s.pair&&now>=this.hud.nextMap)this.hud.peer(this.duo.status())
        this.hud.update(s,now,this.fps)
        this.arcade.update(s,this.wallet,now)
        this.finish.show(s)
      }
    }else{
      if(!this.menu.page&&this.dirty){
        this.audio.update(s)
        if(!this.hud.root.hidden){this.hud.update(s,now,0);this.arcade.update(s,this.wallet,now)}
      }
      this.hud.expire(now)
      if(turning&&!this.pacer.present(now,frameRates[this.prefs.frameLimit],false))return
      if(!this.dirty){
        if(this.samples<stillSamples(this.menu.page==='photo'?this.menu.orbit:null))g.refine(s,this.samples++)
        return
      }
    }
    this.lastDraw=now
    this.dirty=false
    this.samples=1
    const measure=!still&&this.prefs.dynamic&&this.workTimer.begin()
    try{g.draw(s,s.time,this.menu.page?this.menu.orbit:this.finish.orbit,still)}
    finally{if(measure)this.workTimer.end()}
  }
}

async function start(){
  const release=showPlates(loader)
  try{const app=new Strada();await app.prepare()}finally{release()}
}
export function launch(){return start().catch(fatal)}
