import {difficultyNames,savedDifficulty} from '../difficulty.js'

// One fixed screen. Every option opens its own full page through the address
// hash, so the browser's Back button works as well as the one on the page.
const $=id=>document.getElementById(id)
const all=(q,root=document)=>[...root.querySelectorAll(q)]
const home=$('home'),pages=all('.page')
const names={
  car:Object.fromEntries(all('.numberplate').map(b=>[b.dataset.car,b.textContent])),
  stage:Object.fromEntries(all('[data-stage]').map(b=>[b.dataset.stage,b.firstElementChild.textContent])),
  mode:Object.fromEntries(all('[data-mode]').map(b=>[b.dataset.mode,b.querySelector('b').textContent]))
}
const store='jalan-jauh-setup',SEPANG='6'
const pick={car:'3',stage:'0',mode:'drive'}
try{
  const saved=JSON.parse(localStorage.getItem(store))
  for(const key in pick)if(names[key][saved?.[key]])pick[key]=saved[key]
}catch{}

const press=(q,key,value)=>{for(const b of all(q))b.setAttribute('aria-pressed',String(b.dataset[key]===value))}
let shownCar,shownStage
// Paint and livery live in the game's own settings, so they carry over both ways.
const settings='jalan-jauh-1'
const plates=Object.fromEntries(all('.numberplate').map(b=>[b.dataset.car,b.dataset]))
const paintNames=all('[data-paint]').map(b=>b.title)
const orders=()=>{try{return JSON.parse(localStorage.getItem(settings))??{}}catch{return {}}}
const readDifficulty=()=>difficultyNames[savedDifficulty(orders().difficulty)]
let difficulty=readDifficulty()
function look(car=pick.car){
  const {paints,designs}=orders(),tint=paints?.[car],design=[0,1,2].map(i=>Number.isInteger(designs?.[car]?.[i])?designs[car][i]:0)
  return {tint:Number.isInteger(tint)&&paintNames[tint]?tint:Number(plates[car].tint),design}
}
function repaint(change){
  const now={...look(),...change},data=orders()
  const count=Object.keys(plates).length
  data.paints=Array.from({length:count},(_,i)=>i===Number(pick.car)?now.tint:look(String(i)).tint)
  data.designs=Array.from({length:count},(_,i)=>i===Number(pick.car)?now.design:look(String(i)).design)
  try{localStorage.setItem(settings,JSON.stringify(data))}catch{}
  room?.repaint(now)
  render()
}
let room=null,still=false
async function swap(img,src){
  const next=new Image()
  next.src=src
  img.dataset.want=src
  // Keep the old photo up until the next one can be drawn at once.
  try{await next.decode()}catch{}
  if(img.dataset.want===src)img.src=src
}
function render(){
  const {car,stage,mode}=pick
  $('now-car').textContent=names.car[car]
  $('now-stage').textContent=names.stage[stage]
  $('now-mode').textContent=names.mode[mode]+(mode==='race'?' · '+difficulty:'')
  press('[data-difficulty]','difficulty',difficulty)
  const q=new URLSearchParams({car})
  if(stage===SEPANG)q.set('track','sepang')
  if(mode!=='drive')q.set('mode',mode)
  else if(stage!=='0'&&stage!==SEPANG)q.set('stage',stage)
  if(mode==='race')q.set('difficulty',difficulty.toLowerCase())
  $('play').href='/play?'+q
  const circuit=stage===SEPANG,track=circuit?'&track=sepang':''
  $('quick').href='/play?room=quick&car='+car+track
  $('create').href='/play?room=new&car='+car+track
  press('[data-place]','place',circuit?SEPANG:'0')
  press('.numberplate','car',car)
  if(!$('cars').hidden)document.querySelector('.numberplate[aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'center'})
  press('[data-stage]','stage',stage);press('[data-mode]','mode',mode)
  for(const spec of all('.spec'))spec.hidden=spec.dataset.car!==car
  for(const img of all('.stand img'))img.classList.toggle('on',img.dataset.car===car)
  const {tint,design}=look()
  press('[data-paint]','paint',String(tint));press('[data-livery]','livery',String(design[0]))
  $('ride-name').textContent=names.car[car]
  $('ride-type').textContent=plates[car].type
  $('ride-paint').textContent=paintNames[tint]
  $('part-box').setAttribute('x',stage*200)
  $('hill-map').toggleAttribute('hidden',circuit);$('lap-map').toggleAttribute('hidden',!circuit)
  $('stage-text').textContent=all('[data-stage]')[stage].dataset.text
  if(shownCar!==car){
    shownCar=car
    if(still){
      $('home-wide').srcset='/landing/home-'+car+'.webp'
      $('home-photo').src='/landing/home-'+car+'-tall.webp'
    }
  }
  if(!$('route').hidden&&shownStage!==stage)swap($('stage-photo'),'/landing/stage-'+(shownStage=stage)+'.webp')
  try{localStorage.setItem(store,JSON.stringify(pick))}catch{}
}
function show(){
  const page=pages.find(p=>'#'+p.id===location.hash)
  home.hidden=!!page
  for(const p of pages)p.hidden=p!==page
  if(page)for(const img of all('img[data-src]',page))if(still||!img.closest('.stand'))img.src||=img.dataset.src
  document.title=page?page.querySelector('h2').textContent+' | Jalan Jauh':'Jalan Jauh, a free Malaysian driving game'
  render()
  stage3d()
}
addEventListener('hashchange',()=>{
  show()
  ;(pages.find(p=>!p.hidden)?.querySelector('h2')??home.querySelector('h1')).focus({preventScroll:true})
})
function choose(car){
  if(car===pick.car)return
  pick.car=car
  render()
  room?.change(Number(car),look(car),{later:()=>pick.car===car})
}
for(const b of all('.numberplate'))b.addEventListener('click',()=>choose(b.dataset.car))
for(const b of all('[data-paint]'))b.addEventListener('click',()=>repaint({tint:Number(b.dataset.paint)}))
for(const b of all('[data-livery]'))b.addEventListener('click',()=>{const {design}=look();repaint({design:[Number(b.dataset.livery),design[1],design[2]]})})
for(const b of all('[data-stage]'))b.addEventListener('click',()=>{
  pick.stage=b.dataset.stage
  // Races and time trials always cover the full road, or laps of the circuit.
  if(pick.stage!=='0'&&pick.stage!==SEPANG)pick.mode='drive'
  render()
})
for(const b of all('[data-mode]'))b.addEventListener('click',()=>{
  if(b.dataset.mode==='race'){location.hash='#difficulty';return}
  chooseMode(b.dataset.mode)
})
for(const b of all('[data-difficulty]'))b.addEventListener('click',()=>{
  difficulty=b.dataset.difficulty
  try{localStorage.setItem(settings,JSON.stringify({...orders(),difficulty}))}catch{}
  chooseMode('race')
})
function chooseMode(mode){
  pick.mode=mode
  if(mode!=='drive'&&pick.stage!==SEPANG)pick.stage='0'
  render()
  location.hash='#home'
}
function device(name){
  press('.tabs [data-device]','device',name)
  for(const d of all('.keys'))d.hidden=d.dataset.device!==name
}
for(const b of all('[data-place]'))b.addEventListener('click',()=>{pick.stage=b.dataset.place;render()})
for(const b of all('.tabs [data-device]'))b.addEventListener('click',()=>device(b.dataset.device))
device(matchMedia('(pointer:coarse)').matches?'touch':'keys')
const driver=$('driver')
try{driver.value=localStorage.getItem('jalan-jauh-name')??''}catch{}
driver.addEventListener('input',()=>{try{localStorage.setItem('jalan-jauh-name',driver.value.trim())}catch{}})
$('join').addEventListener('submit',e=>{
  e.preventDefault()
  const code=$('code').value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(-5)
  if(/^[A-HJ-NP-Z2-9]{5}$/.test(code))location.href='/play?room='+code+'&car='+pick.car
  else{$('join-note').textContent='Enter the 5 characters of the room code.';$('code').focus()}
})
addEventListener('keydown',e=>{
  if(!$('cars').hidden&&(e.key==='ArrowLeft'||e.key==='ArrowRight')&&!e.target.matches?.('input')){
    const list=all('.numberplate'),at=list.findIndex(b=>b.dataset.car===pick.car)
    const next=list[(at+(e.key==='ArrowRight'?1:list.length-1))%list.length]
    choose(next.dataset.car);next.focus({preventScroll:true});e.preventDefault();return
  }
  if(e.key==='Escape'&&home.hidden)location.hash='#home'
  else if(e.key==='Enter'&&!home.hidden&&!e.target.closest?.('a,button'))$('play').click()
})
// ---- the live car
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches,coarse=matchMedia('(pointer:coarse)').matches
let measured={at:-1,page:''}
// The largest clear rectangle for the car, between the signs on the page.
function region(page){
  const now=performance.now()
  if(measured.page===page&&now-measured.at<250)return measured.box
  const w=innerWidth,h=innerHeight,rect=id=>document.querySelector(id).getBoundingClientRect(),edge=Math.max(12,w*.025)
  let box
  if(page==='cars')box={l:edge,r:w-edge,t:rect('#cars header').bottom+6,b:rect('.deck').top-10}
  else{
    const words=[...document.querySelectorAll('.title > *')].map(x=>x.getBoundingClientRect().bottom),title={bottom:Math.max(...words)},nav=rect('.home nav'),go=rect('.go'),label=$('ride').offsetHeight
    const tries=[
      {l:edge,r:w-edge,t:title.bottom+8,b:nav.top-12},
      {l:nav.right+24,r:w-edge,t:edge,b:go.top-14},
      {l:rect('h1').right<w*.6?w*.42:edge,r:w-edge,t:edge,b:Math.min(nav.top,go.top)-10}
    ]
    const fit=b=>Math.min((b.r-b.l)/4.4,(b.b-b.t-label)/1.75)
    // Clear of the heading, unless the heading leaves no room beside it.
    box=tries.filter(b=>b.t>=title.bottom||b.l>=rect('h1').right+10||b.l>=nav.right).sort((a,b)=>fit(b)-fit(a))[0]
    const ride=$('ride')
    ride.style.left=(box.l+box.r)/2+'px'
    ride.style.top=box.t+Math.max(0,(box.b-box.t-label)*.10)+'px'
    box={...box,t:box.t+label*.92+Math.max(0,(box.b-box.t-label)*.10)}
  }
  measured={at:now,page,box}
  return box
}
const live=()=>!home.hidden||!$('cars').hidden
function stage3d(){
  if(!room)return
  measured.at=-1
  room.setPage(home.hidden?'cars':'home')
  if(live()&&!document.hidden)room.run()
  else room.stop()
}
// No live car on this device, or not wanted: show it in photos instead.
function photos(){still=true;shownCar=null;show()}
async function openShowroom(){
  if(navigator.connection?.saveData)return photos()
  const test=document.createElement('canvas').getContext('webgl2')
  if(!test)return photos()
  test.getExtension('WEBGL_lose_context')?.loseContext()
  try{
    const {Showroom}=await import('./showroom.js')
    const made=new Showroom($('live'),{coarse,reduced:calm,region})
    const first=pick.car
    await made.load(Number(first),look(first))
    room=made
    document.body.classList.add('live')
    if(pick.car!==first)room.change(Number(pick.car),look(),{later:()=>true})
    stage3d()
  }catch(error){console.warn('Showing photos instead of the live car.',error);return photos()}
  addEventListener('resize',()=>{measured.at=-1;room.resize()})
  document.addEventListener('visibilitychange',stage3d)
  $('live').addEventListener('webglcontextlost',()=>{document.body.classList.remove('live');room.stop();room=null;photos()})
  // Drag to spin, pinch or scroll to zoom, double-click to reset.
  const fingers=new Map();let gap=0
  const own=e=>room&&!e.target.closest('a,button,.deck,header,nav,.go')
  for(const page of [home,$('cars')]){
    page.addEventListener('pointerdown',e=>{
      if(!own(e)||e.button>0)return
      page.setPointerCapture(e.pointerId)
      fingers.set(e.pointerId,{x:e.clientX,y:e.clientY,t:e.timeStamp})
      room.held=true;room.spin=0
      document.body.classList.add('held');$('ride-hint').classList.add('done')
      if(fingers.size===2){const [a,b]=[...fingers.values()];gap=Math.hypot(a.x-b.x,a.y-b.y)||1}
    })
    page.addEventListener('pointermove',e=>{
      const f=fingers.get(e.pointerId)
      if(!f||!room)return
      const dx=e.clientX-f.x,dy=e.clientY-f.y,dt=(e.timeStamp-f.t)/1000
      f.x=e.clientX;f.y=e.clientY;f.t=e.timeStamp
      if(fingers.size>1){const [a,b]=[...fingers.values()],now=Math.hypot(a.x-b.x,a.y-b.y)||1;room.pinch(gap/now);gap=now;return}
      room.drag(dx,dy,dt)
    })
    const up=e=>{
      const f=fingers.get(e.pointerId)
      if(!f)return
      fingers.delete(e.pointerId)
      if(room&&e.timeStamp-f.t>90)room.spin=0
      if(!fingers.size){if(room)room.held=false;document.body.classList.remove('held')}
    }
    page.addEventListener('pointerup',up);page.addEventListener('pointercancel',up)
    page.addEventListener('wheel',e=>{if(!own(e))return;e.preventDefault();room.pinch(Math.exp(e.deltaY*.0011))},{passive:false})
    page.addEventListener('dblclick',e=>{if(own(e))room.home()})
  }
}
// Play: the car drives off first, then the game opens.
$('play').addEventListener('click',e=>{
  if(!room||calm||e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||room.move?.kind==='wait')return
  e.preventDefault()
  document.body.classList.add('away')
  const go=()=>{location.href=$('play').href}
  room.leave().then(go)
  setTimeout(go,1600)
})
addEventListener('pageshow',e=>{
  if(!e.persisted)return
  difficulty=readDifficulty()
  render()
  if(room){document.body.classList.remove('away');room.move=null;room.along=0;room.speed=0;stage3d()}
})
show()
if(document.readyState==='complete')openShowroom()
else addEventListener('load',openShowroom,{once:true})
