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
const store='jalan-jauh-setup'
const pick={car:'3',stage:'0',mode:'drive'}
try{
  const saved=JSON.parse(localStorage.getItem(store))
  for(const key in pick)if(names[key][saved?.[key]])pick[key]=saved[key]
}catch{}

const press=(q,key,value)=>{for(const b of all(q))b.setAttribute('aria-pressed',String(b.dataset[key]===value))}
let shownCar,shownStage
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
  $('now-mode').textContent=names.mode[mode]
  const q=new URLSearchParams({car})
  if(mode!=='drive')q.set('mode',mode)
  else if(stage!=='0')q.set('stage',stage)
  $('play').href='/play?'+q
  $('quick').href='/play?room=quick&car='+car
  $('create').href='/play?room=new&car='+car
  press('.numberplate','car',car);press('[data-stage]','stage',stage);press('[data-mode]','mode',mode)
  for(const spec of all('.spec'))spec.hidden=spec.dataset.car!==car
  for(const img of all('.stand img'))img.classList.toggle('on',img.dataset.car===car)
  $('part-box').setAttribute('x',stage*200)
  $('stage-text').textContent=all('[data-stage]')[stage].dataset.text
  if(shownCar!==car){
    shownCar=car
    $('home-wide').srcset='/landing/home-'+car+'.webp'
    $('home-photo').src='/landing/home-'+car+'-tall.webp'
  }
  if(!$('route').hidden&&shownStage!==stage)swap($('stage-photo'),'/landing/stage-'+(shownStage=stage)+'.webp')
  try{localStorage.setItem(store,JSON.stringify(pick))}catch{}
}
function show(){
  const page=pages.find(p=>'#'+p.id===location.hash)
  home.hidden=!!page
  for(const p of pages)p.hidden=p!==page
  if(page)for(const img of all('img[data-src]',page))img.src||=img.dataset.src
  document.title=page?page.querySelector('h2').textContent+' | Jalan Jauh':'Jalan Jauh, a free Malaysian driving game'
  render()
}
addEventListener('hashchange',()=>{
  show()
  ;(pages.find(p=>!p.hidden)?.querySelector('h2')??home.querySelector('h1')).focus({preventScroll:true})
})
for(const b of all('.numberplate'))b.addEventListener('click',()=>{pick.car=b.dataset.car;render()})
for(const b of all('[data-stage]'))b.addEventListener('click',()=>{
  pick.stage=b.dataset.stage
  // Races and time trials always cover the full road.
  if(pick.stage!=='0')pick.mode='drive'
  render()
})
for(const b of all('[data-mode]'))b.addEventListener('click',()=>{
  pick.mode=b.dataset.mode
  if(pick.mode!=='drive')pick.stage='0'
  render()
  location.hash='#home'
})
function device(name){
  press('.tabs button','device',name)
  for(const d of all('.keys'))d.hidden=d.dataset.device!==name
}
for(const b of all('.tabs button'))b.addEventListener('click',()=>device(b.dataset.device))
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
  if(e.key==='Escape'&&home.hidden)location.hash='#home'
  else if(e.key==='Enter'&&!home.hidden&&!e.target.closest?.('a,button'))$('play').click()
})
show()
