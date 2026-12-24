// Route signboard and car picker. Without this script every link still works.
const all=(q,root=document)=>[...root.querySelectorAll(q)]
const stages=all('[data-stage]'),photo=document.getElementById('stage-photo')
const text=document.getElementById('stage-text'),link=document.getElementById('stage-link')
const part=document.getElementById('part-box')
let wanted=0
for(const button of stages)button.addEventListener('click',async()=>{
  const i=wanted=Number(button.dataset.stage),name=button.firstElementChild.textContent
  for(const b of stages)b.setAttribute('aria-pressed',b===button)
  part.setAttribute('x',i*200)
  text.textContent=button.dataset.text
  link.textContent='Start at '+name
  link.href=i?'/play?stage='+i:'/play'
  // Swap only once the next photo is decoded, so the frame never flashes empty.
  const next=new Image()
  next.src='/landing/stage-'+i+'.webp'
  try{await next.decode()}catch{}
  if(wanted===i)photo.src=next.src
})
const picks=all('.pick [data-car]')
for(const button of picks)button.addEventListener('click',()=>{
  const id=button.dataset.car
  for(const b of picks)b.setAttribute('aria-pressed',b===button)
  for(const img of all('.stand img')){img.loading='eager';img.classList.toggle('on',img.dataset.car===id)}
  for(const spec of all('.spec'))spec.hidden=spec.dataset.car!==id
})
