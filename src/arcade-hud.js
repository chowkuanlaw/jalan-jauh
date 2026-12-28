import {MAX_HEAT} from './police.js'
import {money} from './economy.js'
import {boostAllowed} from './boost.js'
const text=(el,v)=>{if(el.textContent!==v)el.textContent=v}
const scale=(el,axis,v)=>{const t='scale'+axis+'('+v.toFixed(3)+')';if(el.style.transform!==t)el.style.transform=t}

// What the arcade side of the game shows while driving.
export class ArcadeHud{
  constructor(hud){
    this.root=document.createElement('div')
    this.root.id='arcade'
    this.root.innerHTML='<div id="rush"></div><div id="polisGlow"></div><div id="nitroBar"><i></i></div><span id="nitroKey">NITRO<br>SHIFT</span>'+
      '<span id="tow">SLIPSTREAM</span><div id="stunt" role="status"><b></b><strong></strong><small></small></div><span id="cash"></span>'+
      '<div id="chase" hidden><span id="stars"></span><span id="chaseWord"></span><span class="meter"><i></i></span><span id="bounty"></span></div>'
    hud.root.append(this.root)
    const find=q=>this.root.querySelector(q)
    this.bar=find('#nitroBar');this.fill=find('#nitroBar i');this.key=find('#nitroKey');this.tow=find('#tow');this.box=find('#stunt');this.cash=find('#cash')
    this.chase=find('#chase');this.stars=find('#stars');this.word=find('#chaseWord');this.meter=find('.meter');this.bounty=find('#bounty')
    this.rush=find('#rush');this.glow=find('#polisGlow')
    this.until=0;this.lit=0;this.heat=-1
  }
  stunt(title,value,note='',lost=false,seconds=1.5){
    const [b,strong,small]=this.box.children
    text(b,title);text(strong,value);text(small,note)
    this.box.className=(lost?'lost ':'')+'on'
    void this.box.offsetWidth
    this.box.classList.add('pop')
    this.until=performance.now()+seconds*1000
  }
  paid(){this.cash.classList.add('up');this.lit=performance.now()+900}
  update(s,wallet,now){
    const on=boostAllowed(s)
    this.bar.hidden=this.key.hidden=!on
    if(on){
      scale(this.fill,'Y',s.nitro)
      this.bar.classList.toggle('full',s.nitro>.985);this.bar.classList.toggle('on',s.nitroOn>.3)
    }
    this.tow.classList.toggle('on',s.draft>.35)
    this.rush.style.opacity=(s.nitroOn*.9).toFixed(2)
    const q=s.stunts
    if(q?.driftTime>.35){
      const [b,strong,small]=this.box.children
      text(b,'Drift');text(strong,String(Math.round(q.drift+30)));text(small,q.combo?'Combo ×'+q.combo:'')
      this.box.className='on';this.until=now+500
    }else if(this.until&&now>this.until){this.box.classList.remove('on','pop');this.until=0}
    text(this.cash,money(wallet.ringgit))
    if(this.lit&&now>this.lit){this.cash.classList.remove('up');this.lit=0}
    const p=s.police
    this.chase.hidden=!p
    if(!p){this.glow.style.opacity=0;this.heat=-1;return}
    if(this.heat!==p.heat){this.heat=p.heat;this.stars.innerHTML='<i>'+'★'.repeat(p.heat)+'</i>'+'★'.repeat(MAX_HEAT-p.heat)}
    const caught=p.bust>.02
    text(this.word,!s.started?'GET AWAY':caught?'ARREST':p.escape>.02?'ESCAPING':p.met?'IN PURSUIT':'POLIS ON THE WAY')
    this.meter.classList.toggle('free',!caught)
    scale(this.meter.firstChild,'X',caught?p.bust:p.escape)
    this.chase.classList.toggle('danger',p.bust>.3)
    text(this.bounty,'Bounty '+money(p.bounty))
    this.glow.style.opacity=(Math.max(0,1-p.near/55)*.5).toFixed(2)
    this.glow.classList.toggle('swap',Math.floor(now/170)%2===0)
  }
}
