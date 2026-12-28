// Multiplayer rooms for up to six drivers. The driver who makes the room is
// its host: they choose the weather, start the race and simulate any computer
// cars. Everyone simulates their own car and shares its position.
import {Wire,isLocal} from './wire.js'
import {Voice} from './voice.js'
import {frameOf,cleanName,readDriver} from './net-car.js'
import {garageCars,colours} from './motor.js'
import {countText,showCount} from './countdown.js'
import {raceGrid,grandPrixRivals,difficultyNames,raceAfterFinish,raceOver,retire} from './race.js'
import {weatherNames} from './climate.js'
import {onCircuit,lapChoices,trackId,trackNames,trackQuery} from './venue.js'
import {LENGTH,clamp,gapTo,roadPoint} from './route.js'
import {icon} from './icons.js'
import {Vector3} from 'three'

export const SEATS=6
const letters='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',RATE=140,LEAD=6000
const $=id=>document.getElementById(id)
const random=(n,set)=>Array.from(crypto.getRandomValues(new Uint8Array(n)),v=>set[v%set.length]).join('')
const safe=s=>String(s).replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';')
export const roomCode=s=>{const c=String(s??'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(-5);return /^[A-HJ-NP-Z2-9]{5}$/.test(c)?c:''}
const messages={
  setup:'Live rooms are not set up on this site yet.',
  network:'Could not reach the live rooms. Check your connection and try again.',
  code:'Enter the 5 characters of the room code.',
  gone:'The host left, so the room is closed.',
  empty:'That room is not open. Check the code, or create your own.',
  full:'That room is full.',
  kick:'The host removed you from the room.'
}
const skies=['Journey','Afternoon','Sunset']
const row=(action,label,art,right='',main=false)=>'<button data-action="room-'+action+'" class="row duplex'+(main?' entry':'')+'">'+icon(art)+'<span>'+label+'</span>'+(right?'<span class="end">'+right+'</span>':'')+'</button>'
const note=t=>'<p class="driveNote">'+t+'</p>'

export class Room{
  constructor(app,staging=false){
    this.app=app
    this.online=!staging&&/^https?:$/.test(location.protocol)
    this.id=random(10,'abcdefghijkmnpqrstuvwxyz23456789')
    this.peers=new Map()
    this.voice=new Voice(this)
    this.open=new Map()
    this.code='';this.host=false;this.phase='idle';this.notice='';this.ready=false
    this.offset=0;this.best=Infinity
    this.setup={weather:0,sky:1,difficulty:0,ai:true,listed:true,track:trackId,laps:0}
    try{this.name=cleanName(localStorage.getItem('jalan-jauh-name'))}catch{}
    this.name||=''
  }
  get active(){return !!this.code}
  get racing(){return this.phase==='race'}
  get locked(){return this.phase==='count'}
  get clock(){return Date.now()+(this.host?0:this.offset)}
  get humans(){return 1+this.peers.size}
  me(){
    const s=this.app.state,p=this.app.prefs
    return {id:this.id,n:this.name||'Driver',g:s.garage,p:p.paints[s.garage],d:p.designs[s.garage]}
  }
  hello(){
    return {ev:'hi',...this.me(),t:this.joined,rd:this.ready?1:0,h:this.host?1:0,v:this.voice.on?1:0,on:this.racing||this.locked?1:0,set:this.host?this.setup:undefined}
  }
  say(m){this.wire?.send({...m,id:this.id})}
  // ---- finding rooms
  async browse(){
    if(this.lobby||this.active)return
    this.open.clear()
    const w=this.lobby=new Wire('lobby',m=>this.advert(m))
    try{await w.open();w.send({ev:'q'})}
    catch(e){if(this.lobby===w){this.lobby=null;w.close();this.notice=messages[e.message]||messages.network;this.refresh()}}
  }
  advert(m){
    if(m?.ev==='q'&&this.host&&this.active){this.list();return}
    if(m?.ev!=='ad'||!roomCode(m.c)||m.c!==roomCode(m.c)||m.c===this.code)return
    if(m.gone)this.open.delete(m.c)
    else{
      this.open.set(m.c,{code:m.c,name:cleanName(m.n)||'Driver',count:clamp(m.k|0,1,SEATS),on:!!m.on,track:m.tk===1?1:0,seen:Date.now()})
      // Two drivers who searched at the same moment each made a room. The one
      // with the later code moves over.
      if(this.auto&&this.host&&!this.peers.size&&this.phase==='lobby'&&!m.on&&(m.tk===1?1:0)===this.setup.track&&(m.k|0)<SEATS&&m.c<this.code){this.move(m.c);return}
    }
    this.refresh()
  }
  list(gone=false){
    if(!this.host||!this.lobby)return
    const shut=gone||!this.setup.listed||this.humans>=SEATS
    this.lobby.send(shut?{ev:'ad',c:this.code,gone:1}:{ev:'ad',c:this.code,n:this.name||'Driver',k:this.humans,on:this.phase!=='lobby'?1:0,tk:this.setup.track})
  }
  elsewhere(code,circuit){
    this.say({ev:'bye',h:0})
    location.replace(location.pathname+trackQuery(circuit,code?'room='+code:'lobby=1')+(isLocal()?'#local':''))
  }
  free(){return this.rooms().find(r=>!r.on&&r.count<SEATS&&r.track===trackId)}
  rooms(){
    const now=Date.now()
    return [...this.open.values()].filter(r=>now-r.seen<9000).sort((a,b)=>a.on-b.on||b.count-a.count)
  }
  async quick(){
    this.work='Looking for a race…';this.refresh(true)
    await this.browse()
    if(!this.lobby){this.work='';this.refresh(true);return}
    // Several short waits, because one busy moment while the scene loads can
    // swallow a single long one before any answer is read.
    let found
    for(let i=0;i<6&&!found;i++){
      if(i%2===0)this.lobby?.send({ev:'q'})
      await new Promise(r=>setTimeout(r,450))
      found=this.free()
    }
    if(found){await this.enter(found.code,false);if(this.active){this.ready=true;this.announce()}}
    else{this.setup.listed=this.setup.ai=true;await this.enter(random(5,letters),true);if(this.active)this.auto=Date.now()+25000}
  }
  async move(code){
    this.leave()
    await this.enter(code,false)
    if(this.active){this.ready=true;this.announce()}
  }
  // ---- entering and leaving
  async enter(code,host){
    if(this.active)return
    this.takeName()
    this.notice='';this.work=host?'Making the room…':'Joining the room…'
    this.refresh(true)
    const p=this.app.prefs,w=new Wire('room-'+code,m=>{if(this.wire===w)this.hear(m)})
    this.wire=w
    try{await w.open()}
    catch(e){w.close();this.wire=null;this.work='';this.notice=messages[e.message]||messages.network;this.refresh(true);return}
    this.code=code;this.host=host;this.phase='lobby';this.joined=Date.now();this.ready=false;this.work=''
    this.peers.clear();this.hostId=host?this.id:'';this.offset=0;this.best=Infinity;this.auto=0
    if(host)Object.assign(this.setup,{weather:p.weather,sky:p.sky,difficulty:p.difficulty,laps:p.laps})
    this.say(this.hello())
    this.timer=setInterval(()=>this.beat(),1500)
    if(host&&!this.lobby)await this.shareLobby()
    if(!host){this.lobby?.close();this.lobby=null}
    this.list()
    try{history.replaceState(null,'',location.pathname+trackQuery(trackId,'room='+code)+(isLocal()?'#local':''))}catch{}
    this.app.applyPrefs()
    this.refresh(true)
  }
  async shareLobby(){
    const w=this.lobby=new Wire('lobby',m=>this.advert(m))
    try{await w.open()}catch{w.close();this.lobby=null}
  }
  leave(reason){
    if(!this.active)return
    this.voice.leave(true)
    this.say({ev:'bye',h:this.host?1:0})
    this.list(true)
    clearInterval(this.timer)
    this.wire?.close();this.lobby?.close()
    this.wire=this.lobby=null
    const running=this.phase!=='lobby'
    this.code='';this.host=false;this.phase='idle';this.peers.clear();this.ready=false;this.auto=0
    this.notice=messages[reason]||''
    this.tags(false)
    try{history.replaceState(null,'',location.pathname+trackQuery()+(isLocal()?'#local':''))}catch{}
    const a=this.app
    if(running&&reason&&a.state.finished&&a.state.race){
      // The result stays up. Cars that were still out can no longer finish.
      for(const r of a.state.race.order)retire(r)
      if(a.menu.page==='finish')a.menu.build()
    }else if(running){
      a.restart(Math.min(a.state.d,LENGTH-100),'drive')
      if(reason)a.hud.toast(this.notice,4)
    }else a.applyPrefs()
    this.refresh(true)
  }
  takeName(){
    const v=$('pilotName')
    if(v)this.name=cleanName(v.value)
    try{localStorage.setItem('jalan-jauh-name',this.name)}catch{}
  }
  announce(){this.say(this.hello());this.list();this.refresh(true)}
  beat(){
    if(!this.active)return
    const now=Date.now()
    this.say(this.hello())
    this.list()
    if(!this.host&&this.hostId)this.say({ev:'pg',to:this.hostId,t:performance.now()})
    for(const [id,p] of this.peers)if(now-p.seen>(this.racing?25000:14000))this.drop(id)
    if(!this.host&&!this.hostId&&now-this.joined>7000){this.leave('empty');return}
    if(this.host&&this.auto&&this.phase==='lobby'){
      const waiting=[...this.peers.values()].some(p=>!p.rd)
      if(now>this.auto+(waiting?8000:0)){this.auto=0;this.begin(true)}
    }
    if(document.hidden&&this.racing)this.share(true)
    this.refresh()
  }
  drop(id){
    const p=this.peers.get(id)
    if(!p)return
    this.peers.delete(id)
    this.voice.sync()
    if(this.app.menu.page!=='lobby')this.app.hud.toast(p.n+' left',2)
    // Nobody waits for a driver who has gone.
    const row=this.cars&&this.app.state.race?.order.find(r=>r.car&&r.car===this.cars.get(id))
    if(row)retire(row)
    if(id===this.hostId)this.leave('gone')
    else{this.list();this.settle();this.refresh()}
  }
  // ---- messages. Host commands count only from the first host heard.
  hear(m){
    if(!m||typeof m!=='object'||m.id===this.id||typeof m.id!=='string'||!/^[a-z0-9]{1,16}$/.test(m.id))return
    const boss=!this.host&&m.id===this.hostId
    if(m.ev==='hi'){
      const d=readDriver(m)
      if(!d)return
      if(!this.host&&!this.hostId&&m.h)this.hostId=m.id
      let p=this.peers.get(m.id)
      if(!p){
        if(this.host&&this.humans>=SEATS){this.say({ev:'kk',to:m.id,why:'full'});return}
        p={};this.peers.set(m.id,p)
        this.say(this.hello())
        if(this.app.menu.page!=='lobby')this.app.hud.toast(d.n+' joined',2)
        else this.app.audio.cue('tap')
        this.list()
      }
      Object.assign(p,d,{rd:!!m.rd,on:!!m.on,v:!!m.v,t:Number(m.t)||0,seen:Date.now(),h:m.id===this.hostId})
      this.voice.sync()
      if(m.id===this.hostId&&m.set)this.adopt(m.set)
      this.refresh()
      return
    }
    const p=this.peers.get(m.id)
    if(p)p.seen=Date.now()
    if(m.ev==='bye'){this.drop(m.id);return}
    if(m.ev==='kk'&&(boss||!this.hostId)&&m.to===this.id){this.leave(m.why==='full'?'full':'kick');return}
    if(m.ev==='pg'&&this.host&&m.to===this.id){this.say({ev:'po',to:m.id,t:m.t,w:Date.now()});return}
    if(m.ev==='po'&&boss&&m.to===this.id&&Number.isFinite(m.t)&&Number.isFinite(m.w)){
      const trip=performance.now()-m.t
      if(trip>=0&&trip<this.best+8){this.best=Math.min(this.best,trip);this.offset=m.w+trip/2-Date.now()}
      return
    }
    if(m.ev==='vc'){if(p?.v)this.voice.signal(m);return}
    if(m.ev==='start'&&boss){this.lineUp(m);return}
    if(m.ev==='st'&&(this.racing||this.locked)){
      this.cars?.get(m.id)?.receive(m.q,this.clock)
      if(boss&&Array.isArray(m.ai))for(const r of m.ai.slice(0,SEATS))if(Array.isArray(r))this.cars?.get('ai'+r[0])?.receive(r[1],this.clock)
      return
    }
    if(m.ev==='end'){
      this.result(m.id,m.f)
      if(boss&&Array.isArray(m.ai))for(const r of m.ai.slice(0,SEATS))if(Array.isArray(r))this.result('ai'+r[0],r[1])
    }
  }
  adopt(set){
    // The host is at the other track: open this room there.
    const there=trackNames[set.track]?set.track:0
    if(there!==trackId&&this.phase==='lobby'){if(this.code)this.elsewhere(this.code,there);return}
    const was=JSON.stringify(this.setup),int=(v,n)=>Number.isInteger(v)&&v>=0&&v<n?v:0
    this.setup={weather:int(set.weather,weatherNames.length),sky:int(set.sky,3),difficulty:int(set.difficulty,difficultyNames.length),ai:!!set.ai,listed:!!set.listed,track:trackId,laps:int(set.laps,lapChoices.length)}
    if(JSON.stringify(this.setup)!==was)this.app.applyPrefs()
  }
  // ---- the race
  begin(force=false){
    if(!this.host||this.phase!=='lobby')return
    const late=[...this.peers.values()].filter(p=>!p.rd)
    if(late.length&&!force&&!(Date.now()<this.armed)){
      this.armed=Date.now()+5000
      this.notice='Not ready: '+late.map(p=>p.n).join(', ')+'. Choose Start race again to go anyway.'
      this.refresh(true);return
    }
    if(this.humans<2&&!this.setup.ai){this.notice='Wait for another driver, or turn on computer cars.';this.refresh(true);return}
    const people=[this.me(),...[...this.peers.values()].map(({id,n,g,p,d})=>({id,n,g,p,d}))]
    for(let i=people.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[people[i],people[j]]=[people[j],people[i]]}
    // Computer cars match the host: Grand Prix cars on the circuit, or the usual field.
    const mine=this.app.state.garage,fast=onCircuit&&garageCars[mine].formula?grandPrixRivals(mine):null
    const bots=this.setup.ai?raceGrid.slice(0,SEATS-people.length).map((r,i)=>({id:'ai'+i,ai:1,n:r.name,g:fast?fast[i]:r.carId,p:fast?garageCars[fast[i]].tint:r.tint,d:[0,0,0]})):[]
    const m={ev:'start',at:Date.now()+LEAD,grid:[...bots,...people],set:this.setup}
    this.say(m)
    for(const t of [350,1100])setTimeout(()=>{if(this.startAt===m.at)this.say(m)},t)
    this.lineUp(m)
  }
  async lineUp(m){
    if(!Number.isFinite(m.at)||m.at===this.startAt||Math.abs(m.at-this.clock)>30000||!Array.isArray(m.grid)||m.grid.length>SEATS)return
    const grid=[]
    for(const r of m.grid){const d=readDriver(r);if(!d)return;d.ai=!!r.ai;grid.push(d)}
    if(!grid.some(r=>r.id===this.id)||new Set(grid.map(r=>r.id)).size!==grid.length)return
    if(m.set&&!this.host)this.adopt(m.set)
    this.startAt=m.at
    this.grid=grid
    this.auto=0;this.notice='';this.armed=0
    const a=this.app,s=a.state
    this.phase='count'
    a.game.lightModels(grid.filter(r=>r.id!==this.id).map(r=>r.g))
    s.roomGrid=grid.map(r=>({...r,me:r.id===this.id,drive:this.host&&r.ai}))
    a.restart(0,'race')
    s.roomGrid=null
    this.cars=new Map(s.traffic.map(t=>[t.owner,t]))
    this.finals=new Map();this.sent=false;this.shareAt=0
    a.audio.cue('confirm')
    this.say(this.hello())
  }
  gate(){
    if(!this.active)return
    const a=this.app,s=a.state,left=this.startAt-this.clock,flag=$('duoCount')
    if(this.locked){
      if(left<=0){
        this.phase='race'
        s.started=true
        s.event('start')
        a.step=0;a.last=0
      }
      a.invalidate()
    }
    showCount(flag,this.phase==='lobby'?'':countText(left/1000),a.audio)
  }
  // Everyone's race clock is the time since the shared start.
  sync(){
    const s=this.app.state
    if(!this.racing||!s.race)return
    const t=Math.max(0,(this.clock-this.startAt)/1000-(s.finished?0:this.app.step))
    s.race.elapsed=t
    if(!s.finished)s.runTime=t
  }
  after(seconds){
    const s=this.app.state
    if(!this.racing)return
    if(s.finished){
      for(let t=Math.min(.1,seconds);t>1e-4;t-=1/60)raceAfterFinish(s,Math.min(t,1/60))
      if(!this.sent&&s.race.player.finishTime!=null){this.sent=true;this.finals.set(this.id,s.race.player.finishTime);this.settle()}
      const mark=s.race.order.map(r=>r.finishTime==null?'':r.grid).join()
      if(mark!==this.mark){this.mark=mark;this.settle()}
    }
    this.share()
    this.tags(true)
  }
  share(force=false){
    const now=performance.now(),s=this.app.state
    if(!this.racing||!force&&now<this.shareAt)return
    this.shareAt=now+(s.finished?700:RATE)
    const stamp=this.clock
    const bots=this.host?[...this.cars].filter(([id,t])=>t.owner===id&&!t.net):[]
    this.say({ev:'st',q:frameOf(s,stamp),ai:bots.length?bots.filter(([,t])=>!t.finished).map(([id,t])=>[Number(id.slice(2)),frameOf(t,stamp)]):undefined})
    if(s.finished||bots.some(([,t])=>t.finished))this.say({ev:'end',f:s.race.player.finishTime??undefined,
      ai:bots.filter(([,t])=>t.finishTime!=null).map(([id,t])=>[Number(id.slice(2)),t.finishTime])})
  }
  result(id,time){
    if(!this.racing&&this.phase!=='done'||!Number.isFinite(time)||time<60||time>36000)return
    const t=this.cars?.get(id)
    if(!t?.net||t.finishTime!=null)return
    t.finishTime=time;t.finished=true
    if(t.d<LENGTH-60)t.active=false
    const entry=this.app.state.race?.order.find(r=>r.car===t)
    if(entry){entry.finishTime=time;entry.out=false}
    this.finals.set(id,time)
    this.settle()
  }
  settle(){
    const a=this.app
    if(this.racing&&a.state.finished){raceAfterFinish(a.state,0);a.menu.refreshResult()}
  }
  back(){
    // To the room again, ready for another race.
    if(this.phase==='lobby')return
    const a=this.app
    this.phase='lobby';this.ready=false;this.cars=null;this.startAt=0
    this.tags(false)
    a.restart(0,'drive')
    a.menu.show('lobby')
    this.announce()
  }
  // ---- name tags above the other drivers
  tags(on){
    let box=$('nameTags')
    if(!on){box?.replaceChildren();return}
    if(!box){box=document.createElement('div');box.id='nameTags';box.setAttribute('aria-hidden','true');$('hud').prepend(box)}
    const s=this.app.state,cam=this.app.game.camera,v=this.point??=new Vector3(),w=innerWidth,h=innerHeight
    const seen=new Set()
    if(!s.finished)for(const [id,t] of this.cars){
      if(!t.net||id.startsWith('ai')||!t.active||Math.abs(gapTo(t.d,s.d))>260)continue
      roadPoint(t.d,t.l,1.95,v).project(cam)
      if(v.z>1||Math.abs(v.x)>1.05||Math.abs(v.y)>1.05)continue
      let tag=box.querySelector('[data-id="'+id+'"]')
      if(!tag){tag=document.createElement('span');tag.dataset.id=id;tag.textContent=t.name;tag.style.setProperty('--paint',colours[t.tint][1]);box.append(tag)}
      seen.add(tag)
      tag.classList.toggle('talk',this.voice.talking.has(id))
      tag.style.transform='translate('+((v.x*.5+.5)*w).toFixed(1)+'px,'+((.5-v.y*.5)*h).toFixed(1)+'px) translate(-50%,-100%)'
    }
    for(const tag of [...box.children])if(!seen.has(tag))tag.remove()
  }
  // ---- the menu page
  refresh(force=false){
    const menu=this.app.menu
    if(!menu||menu.page!=='lobby')return
    const key=JSON.stringify([this.code,this.phase,this.notice,this.work,this.ready,this.setup,this.app.state.garage,
      [...this.peers.values()].map(p=>[p.id,p.n,p.g,p.p,p.rd,p.h,p.on,p.v]),this.voice.on,this.voice.muted,this.voice.deaf,this.voice.radio,this.voice.busy,this.active?0:this.rooms().map(r=>[r.code,r.name,r.count,r.on]),this.auto?1:0])
    if(!force&&key===this.shown)return
    this.shown=key
    const focus=document.activeElement?.id,typed={pilotName:$('pilotName')?.value,driveCode:$('driveCode')?.value}
    menu.build()
    for(const id in typed)if(typed[id]!=null&&$(id))$(id).value=typed[id]
    if(focus)$(focus)?.focus()
  }
  get invitation(){return location.origin+location.pathname+trackQuery(trackId,'room='+this.code)+(isLocal()?'#local':'')}
  markup(){
    const say=this.notice?'<p class="driveMessage" role="status">'+safe(this.notice)+'</p>':''
    if(!this.online)return '<div class="stack">'+note('Multiplayer needs the online version of Jalan Jauh.')+'</div>'
    if(this.work)return '<div class="stack lobbyBody"><p class="driveNote" role="status">'+this.work+'</p></div>'
    if(!this.active){
      const list=this.rooms()
      return '<div class="stack lobbyBody">'+say+
        '<label for="pilotName" class="driveTag">Your name</label><input class="roomField" id="pilotName" maxlength="14" autocomplete="nickname" spellcheck="false" placeholder="Driver" value="'+safe(this.name)+'">'+
        row('track','Track','pin',icon('left',14)+trackNames[trackId]+icon('arrow',14))+
        row('quick','Quick match','chequers','Join or start a race',true)+row('create','Create a room','duo')+
        '<label for="driveCode" class="driveTag roomGap">Room code</label><input class="roomField" id="driveCode" maxlength="40" placeholder="ABCDE" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go">'+
        row('join','Join with code','duoKey')+
        '<span class="driveTag roomGap">Open rooms</span>'+(list.length?list.map(r=>row('open-'+r.code,safe(r.name)+'’s room, '+trackNames[r.track],r.track?'chequers':'road',r.on?'Racing':r.count+' / '+SEATS)).join(''):note('No open rooms right now. Create one and other drivers will see it here.'))+'</div>'
    }
    const s=this.setup,you={...this.me(),v:this.voice.on,rd:this.ready,h:this.host,you:true}
    const people=[you,...this.peers.values()].sort((a,b)=>b.h-a.h||(a.t||0)-(b.t||0))
    const choose=(id,label,value,art)=>row(id,label,art,icon('left',14)+value+icon('arrow',14))
    const busy=this.phase==='lobby'&&!this.host&&[...this.peers.values()].some(p=>p.h&&p.on)
    return '<div class="stack lobbyBody">'+say+
      '<div class="inviteBlock"><div><span class="driveTag">Room code</span><strong class="roomCode big">'+this.code+'</strong></div></div>'+
      row('copy','Copy invite link','duoCopy')+(navigator.share?row('share','Share invite','duoShare'):'')+
      '<ul class="roster">'+people.map(p=>'<li data-id="'+p.id+'"><i style="--paint:'+colours[p.p][1]+'"></i><b>'+safe(p.n)+(p.you?' (you)':'')+(p.v?'<span class="onVoice" title="On voice chat">'+icon('mic',15)+'</span>':'')+'</b><span>'+garageCars[p.g].name+'</span><em class="'+(p.h||p.rd?'on':'')+'">'+(p.h?'Host':p.on?'Racing':p.rd?'Ready':'Not ready')+'</em></li>').join('')+'</ul>'+
      (this.host?row('start',this.humans>1||!s.ai?'Start race':'Start race with computer cars','chequers','',true):
        busy?note('A race is on. You join the next one.'):row('ready',this.ready?'Ready. Waiting for the host':'I’m ready','check','',!this.ready))+
      this.voiceMarkup()+
      (this.auto?note('The race starts by itself in a few seconds.'):'')+
      choose('car','My car',garageCars[this.app.state.garage].name,'car')+choose('paint','Colour',colours[you.p][0],'tune')+
      (this.host&&onCircuit?choose('laps','Laps',lapChoices[s.laps],'road'):'')+(this.host?choose('weather','Weather',weatherNames[s.weather],'sun')+choose('sky','Lighting',skies[s.sky],'sun')+
        choose('ai','Computer cars',s.ai?'Fill empty places':'Off','car')+(s.ai?choose('difficulty','Computer pace',difficultyNames[s.difficulty],'timer'):'')+
        choose('listed','Show in open rooms',s.listed?'Yes':'No','view'):
        note(weatherNames[s.weather]+' weather, '+skies[s.sky].toLowerCase()+' light. The host sets these.'))+
      row('leave','Leave room','close')+'</div>'
  }
  voiceMarkup(){
    const v=this.voice,n=v.others
    if(v.busy)return note('Allow the microphone when your browser asks.')
    if(!v.on)return row('voice','Join voice chat','mic',n?n+' on voice':'')+note('Voice goes straight between drivers and is not recorded. The others on the call can see your network address.')
    const b=(action,label,value,on)=>'<button data-action="room-'+action+'" class="row'+(on?'':' off')+'">'+label+(value?'<b>'+value+'</b>':'')+'</button>'
    return '<div class="voiceRow" role="group" aria-label="Voice chat">'+b('mic','Microphone',v.muted?'Muted':'On',!v.muted)+b('speaker','Voices',v.deaf?'Off':'On',!v.deaf)+
      b('radio','Pit radio sound',v.radio?'On':'Off',v.radio)+b('hangup','Leave voice','',true)+'</div>'
  }
  // The voice rows also sit in the pause menu.
  async voiceAct(name){
    const v=this.voice,menu=this.app.menu
    if(name==='voice'){
      const done=v.join()
      this.refresh(true)
      const problem=await done
      if(!this.active)return
      this.notice=problem
      if(menu.page!=='lobby'&&menu.page)menu.build()
      if(!problem)this.app.audio.cue('confirm')
      else if(menu.page!=='lobby')this.app.hud.toast(problem,6)
    }
    if(name==='mic')v.mute()
    if(name==='speaker')v.silence()
    if(name==='radio')v.setRadio()
    if(name==='hangup')v.leave()
    if(menu.page==='lobby')this.refresh(true)
    else if(menu.page)menu.build()
    v.paint()
  }
  bind(){
    this.voice.paint()
    const code=$('driveCode'),name=$('pilotName')
    for(const el of [code,name])el?.addEventListener('keydown',e=>{
      e.stopPropagation()
      if(e.key==='Escape')el.blur()
      if(e.key==='Enter'){e.preventDefault();if(el===code)this.act('join');else el.blur()}
    })
    name?.addEventListener('change',()=>this.takeName())
    if(!this.active&&this.online&&!this.lobby&&!this.work)this.browse()
  }
  async act(name,step=1){
    const a=this.app
    if(['voice','mic','speaker','radio','hangup'].includes(name)){
      if(!this.active)return
      a.audio.cue('tap');this.notice=''
      return this.voiceAct(name)
    }
    if(this.work||this.locked)return
    a.audio.cue('tap')
    this.notice=''
    const spin=(key,n)=>{this.setup[key]=(this.setup[key]+step+n)%n}
    if(name==='quick')return this.quick()
    if(name==='create')return this.enter(random(5,letters),true)
    if(name==='join'){
      const code=roomCode($('driveCode')?.value)
      if(!code){this.notice=messages.code;this.refresh(true);$('driveCode')?.focus();return}
      return this.enter(code,false)
    }
    if(name==='track'&&!this.active){this.elsewhere('',(trackId+step+trackNames.length)%trackNames.length);return}
    if(name.startsWith('open-')){
      const code=roomCode(name.slice(5)),there=this.open.get(code)?.track??0
      if(there!==trackId){this.elsewhere(code,there);return}
      return this.enter(code,false)
    }
    if(name==='back'){this.back();return}
    if(!this.active)return
    if(name==='leave'){this.leave();return}
    if(name==='start'){this.begin();return}
    if(name==='ready'){this.ready=!this.ready;this.announce();return}
    if(name==='copy'){
      try{await navigator.clipboard.writeText(this.invitation);this.notice='Invite link copied'}catch{this.notice=this.invitation}
      this.refresh(true);return
    }
    if(name==='share'){try{await navigator.share({title:'Jalan Jauh',text:'Race me in Jalan Jauh. Room '+this.code,url:this.invitation})}catch{}return}
    if(name==='car'){
      this.work='Bringing out the car…';this.refresh(true)
      try{await a.select((a.state.garage+step+garageCars.length)%garageCars.length)}finally{this.work=''}
    }
    if(name==='paint'){const g=a.state.garage;a.prefs.paints[g]=(a.prefs.paints[g]+step+colours.length)%colours.length;a.setPaint()}
    if(this.host){
      if(name==='weather')spin('weather',weatherNames.length)
      if(name==='sky')spin('sky',3)
      if(name==='laps')spin('laps',lapChoices.length)
      if(name==='difficulty')spin('difficulty',difficultyNames.length)
      if(name==='ai')this.setup.ai=!this.setup.ai
      if(name==='listed')this.setup.listed=!this.setup.listed
      a.applyPrefs()
    }
    this.announce()
  }
}
