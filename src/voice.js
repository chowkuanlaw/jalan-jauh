// Voice chat for a room, the same way Falcon Rise does it: every driver on
// voice has a direct WebRTC line to every other one, set up with a few messages
// over the room's channel. With the pit radio on, the others sound like a race
// radio: a narrow band, some crunch, light static and a click at either end.
import {relay,isLocal} from './wire.js'

const stored='jalan-jauh-radio'
export const micError=(name,ios=false)=>
  name==='NotFoundError'||name==='OverconstrainedError'?'No microphone found on this device.':
  name==='NotReadableError'||name==='AbortError'?'The microphone is busy. Close other apps that use it and try again.':
  name==='SecurityError'?'Voice chat needs a secure (https) page.':
  ios?'The microphone is blocked. On iPhone, open the page menu in the address bar, then Website Settings, and allow the microphone. Reload and try again.':
  'The microphone is blocked. Allow it in your browser settings and try again.'
// The lower id makes the call, so two drivers never call each other at once.
export const caller=(me,other)=>me<other

export class Voice{
  on=false;muted=false;deaf=false;busy=false
  lines=new Map()   // one per other driver: connection, sound and effect
  early=new Map()   // routes that arrived ahead of their call
  meters=new Map()
  talking=new Set()
  constructor(room){
    this.room=room
    this.radio=true
    try{this.radio=localStorage.getItem(stored)!=='0'}catch{}
    this.wake=()=>{if(this.ctx&&this.ctx.state!=='running')this.ctx.resume().catch(()=>{});for(const l of this.lines.values())if(l.el?.paused)l.el.play().catch(()=>{})}
  }
  get supported(){return !!(globalThis.navigator?.mediaDevices?.getUserMedia&&globalThis.RTCPeerConnection)}
  get others(){return [...this.room.peers.values()].filter(p=>p.v).length}
  async join(){
    const room=this.room,code=room.code
    if(this.on||this.busy||!code)return ''
    if(!this.supported)return 'Voice chat does not work in this browser.'
    this.busy=true
    // Make the audio context inside the tap, or a phone keeps it silent.
    this.ctx??=new (window.AudioContext||window.webkitAudioContext)()
    this.ctx.resume().catch(()=>{})
    let stream
    try{stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false})}
    catch(e){return micError(e?.name,/iP(hone|ad|od)/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)}
    finally{this.busy=false}
    // The driver may have left while the browser was asking.
    if(room.code!==code){stream.getTracks().forEach(t=>t.stop());return ''}
    this.stream=stream
    this.on=true;this.muted=this.deaf=false
    if(this.bus)this.bus.gain.value=1
    stream.getAudioTracks()[0]?.addEventListener('ended',()=>{if(this.stream===stream){this.leave();room.app.hud.toast('Microphone disconnected',3);room.refresh(true)}})
    this.watch('me',stream)
    this.timer=setInterval(()=>this.tick(),140)
    addEventListener('pointerup',this.wake)
    room.say(room.hello())
    this.sync();this.paint()
    return ''
  }
  leave(quiet=false){
    if(!this.on)return
    this.on=false
    clearInterval(this.timer)
    removeEventListener('pointerup',this.wake)
    for(const id of [...this.lines.keys()])this.drop(id)
    this.stream.getTracks().forEach(t=>t.stop())
    this.stream=null
    for(const id of [...this.meters.keys()])this.unwatch(id)
    this.talking.clear();this.early.clear()
    this.room.app.audio.quieten(false)
    this.ctx.suspend().catch(()=>{})
    if(!quiet&&this.room.active)this.room.say(this.room.hello())
    this.paint()
  }
  mute(){
    if(!this.on)return
    this.muted=!this.muted
    this.stream.getAudioTracks().forEach(t=>{t.enabled=!this.muted})
    this.paint()
  }
  silence(){
    this.deaf=!this.deaf
    if(this.bus)this.bus.gain.value=this.deaf?0:1
    for(const l of this.lines.values())this.route(l)
  }
  setRadio(){
    this.radio=!this.radio
    try{localStorage.setItem(stored,this.radio?'1':'0')}catch{}
    for(const l of this.lines.values())this.route(l)
  }
  // ---- calls
  sync(){
    if(!this.on)return
    const {peers,id}=this.room
    for(const key of [...this.lines.keys()])if(!peers.get(key)?.v)this.drop(key)
    for(const [key,p] of peers)if(p.v&&!this.lines.has(key)&&caller(id,key))this.call(key)
  }
  line(id,tag){
    const servers=isLocal()?[]:[{urls:['stun:stun.l.google.com:19302','stun:stun1.l.google.com:19302']}]
    const extra=relay();if(extra)servers.push(extra)
    const pc=new RTCPeerConnection({iceServers:servers}),l={id,tag,pc,el:null,fx:null}
    this.lines.set(id,l)
    this.stream.getTracks().forEach(t=>pc.addTrack(t,this.stream))
    pc.onicecandidate=e=>{if(e.candidate)this.post(l,'i',e.candidate.toJSON())}
    pc.ontrack=e=>this.hear(l,e.streams[0]??new MediaStream([e.track]))
    const again=wait=>{if(this.lines.get(id)!==l)return;this.drop(id);setTimeout(()=>this.sync(),wait)}
    pc.onconnectionstatechange=()=>{
      if(pc.connectionState==='failed'||pc.connectionState==='closed')again(2500)
      if(pc.connectionState==='disconnected')setTimeout(()=>{if(pc.connectionState==='disconnected')again(1000)},5000)
    }
    // Room messages can get lost. A call that never connects is made again.
    l.patience=setTimeout(()=>{if(pc.connectionState!=='connected')again(500)},14000)
    return l
  }
  post(l,k,d){this.room.say({ev:'vc',to:l.id,s:l.tag,k,d})}
  async call(id){
    const l=this.line(id,Math.random().toString(36).slice(2,10))
    try{
      await l.pc.setLocalDescription(await l.pc.createOffer())
      this.post(l,'o',l.pc.localDescription.toJSON())
    }catch{this.drop(id)}
  }
  async signal(m){
    const id=m.id
    if(!this.on||m.to!==this.room.id||typeof m.s!=='string'||m.s.length>12||!m.d||typeof m.d!=='object')return
    let l=this.lines.get(id)
    try{
      if(m.k==='o'&&!caller(this.room.id,id)&&m.d.type==='offer'){
        if(l?.tag===m.s)return
        this.drop(id)
        l=this.line(id,m.s)
        await l.pc.setRemoteDescription(m.d)
        await this.routes(l)
        await l.pc.setLocalDescription(await l.pc.createAnswer())
        this.post(l,'a',l.pc.localDescription.toJSON())
      }else if(m.k==='a'&&l?.tag===m.s&&m.d.type==='answer'&&l.pc.signalingState==='have-local-offer'){
        await l.pc.setRemoteDescription(m.d)
        await this.routes(l)
      }else if(m.k==='i'){
        if(l?.tag===m.s&&l.pc.remoteDescription)await l.pc.addIceCandidate(m.d).catch(()=>{})
        else{
          const list=this.early.get(id)??[]
          if(list.length<40)list.push(m)
          this.early.set(id,list)
        }
      }
    }catch{if(l&&this.lines.get(id)===l)this.drop(id)}
  }
  async routes(l){
    const list=this.early.get(l.id)??[]
    this.early.delete(l.id)
    for(const m of list)if(m.s===l.tag)await l.pc.addIceCandidate(m.d).catch(()=>{})
  }
  drop(id){
    const l=this.lines.get(id)
    if(!l)return
    this.lines.delete(id)
    clearTimeout(l.patience)
    l.pc.onconnectionstatechange=l.pc.ontrack=l.pc.onicecandidate=null
    try{l.pc.close()}catch{}
    if(l.fx){try{l.fx.source.disconnect();l.fx.out.disconnect();l.fx.hiss.stop();l.fx.static.disconnect()}catch{}}
    if(l.el){l.el.pause();l.el.srcObject=null}
    this.unwatch(id);this.talking.delete(id)
    this.paint()
  }
  // ---- sound
  hear(l,stream){
    if(l.el)return
    // The element must keep playing, even muted, or the browser stops the stream.
    const el=l.el=new Audio()
    el.autoplay=true;el.muted=this.deaf;el.srcObject=stream
    el.setAttribute('playsinline','')
    el.play().catch(()=>{})
    this.effect(l,stream)
    this.route(l)
    this.watch(l.id,stream)
  }
  effect(l,stream){
    const c=this.ctx
    try{
      if(!this.bus){this.bus=c.createGain();this.bus.gain.value=this.deaf?0:1;this.bus.connect(c.destination)}
      const filter=(type,hz,q,gain=0)=>{const f=c.createBiquadFilter();f.type=type;f.frequency.value=hz;f.Q.value=q;f.gain.value=gain;return f}
      const source=c.createMediaStreamSource(stream),crunch=c.createWaveShaper(),press=c.createDynamicsCompressor(),out=c.createGain()
      this.curve??=Float32Array.from({length:1024},(_,i)=>Math.tanh((i/1023*2-1)*2.6)/Math.tanh(2.6))
      crunch.curve=this.curve;crunch.oversample='2x'
      press.threshold.value=-30;press.knee.value=6;press.ratio.value=10;press.attack.value=.003;press.release.value=.15
      out.gain.value=0
      ;[source,filter('highpass',380,.8),filter('lowpass',2900,.9),filter('peaking',1700,1.1,6),crunch,press,out,this.bus].reduce((a,b)=>(a.connect(b),b))
      const hiss=c.createBufferSource(),level=c.createGain()
      hiss.buffer=this.noise();hiss.loop=true;level.gain.value=0
      ;[hiss,filter('bandpass',2300,.7),level,this.bus].reduce((a,b)=>(a.connect(b),b))
      hiss.start()
      l.fx={source,out,hiss,static:level}
    }catch{l.fx=null}
  }
  noise(){
    if(!this.white){
      const b=this.white=this.ctx.createBuffer(1,this.ctx.sampleRate,this.ctx.sampleRate),d=b.getChannelData(0)
      for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1
    }
    return this.white
  }
  route(l){
    if(!l.el)return
    const radio=this.radio&&!!l.fx
    l.el.muted=this.deaf||radio
    if(l.fx){
      l.fx.out.gain.setTargetAtTime(radio?1.5:0,this.ctx.currentTime,.02)
      if(!radio)l.fx.static.gain.setTargetAtTime(0,this.ctx.currentTime,.02)
    }
  }
  // A click when a driver starts to talk and a short hiss when they stop.
  squelch(l,on){
    if(!l?.fx||!this.radio||this.deaf)return
    const c=this.ctx,t=c.currentTime
    l.fx.static.gain.setTargetAtTime(on?.012:0,t,.03)
    const s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain(),length=on?.045:.22
    s.buffer=this.noise();f.type='bandpass';f.frequency.value=on?1800:2600;f.Q.value=.6
    g.gain.setValueAtTime(on?.22:.16,t);g.gain.exponentialRampToValueAtTime(.0001,t+length)
    s.connect(f);f.connect(g);g.connect(this.bus)
    s.start(t,Math.random()*.5);s.stop(t+length+.02)
  }
  // ---- who is talking
  watch(key,stream){
    this.unwatch(key)
    try{
      const source=this.ctx.createMediaStreamSource(stream),meter=this.ctx.createAnalyser()
      meter.fftSize=512
      source.connect(meter)
      this.meters.set(key,{source,meter,data:new Uint8Array(512),until:0})
    }catch{}
  }
  unwatch(key){
    try{this.meters.get(key)?.source.disconnect()}catch{}
    this.meters.delete(key)
  }
  tick(){
    const now=performance.now()
    let changed=false
    for(const [key,m] of this.meters){
      m.meter.getByteTimeDomainData(m.data)
      let peak=0
      for(let i=0;i<m.data.length;i+=2)peak=Math.max(peak,Math.abs(m.data[i]-128))
      if(peak>9&&!(key==='me'&&this.muted))m.until=now+350
      const on=m.until>now
      if(on===this.talking.has(key))continue
      on?this.talking.add(key):this.talking.delete(key)
      changed=true
      if(key!=='me')this.squelch(this.lines.get(key),on)
    }
    if(!changed)return
    // Engines step back while somebody speaks.
    this.room.app.audio.quieten(!this.deaf&&[...this.talking].some(k=>k!=='me'))
    this.paint()
  }
  paint(){
    if(!globalThis.document)return
    const mic=document.getElementById('mic')
    if(mic){
      mic.hidden=!this.on
      mic.classList.toggle('off',this.muted)
      mic.classList.toggle('talk',this.talking.has('me'))
      mic.setAttribute('aria-pressed',String(this.muted))
      mic.setAttribute('aria-label',this.muted?'Turn microphone on':'Mute microphone')
      mic.title=(this.muted?'Microphone muted':'Microphone on')+' · T'
    }
    for(const li of document.querySelectorAll('.roster li[data-id]'))li.classList.toggle('talk',this.talking.has(li.dataset.id===this.room.id?'me':li.dataset.id))
    let box=document.getElementById('onAir')
    if(!box&&this.on){box=document.createElement('div');box.id='onAir';box.setAttribute('aria-hidden','true');document.getElementById('hud').after(box)}
    if(!box)return
    const names=[...this.talking].filter(k=>k!=='me'&&!this.deaf).map(k=>this.room.peers.get(k)?.n).filter(Boolean)
    box.replaceChildren(...names.map(n=>{const s=document.createElement('span');s.textContent=n;return s}))
  }
}
