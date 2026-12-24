// The live car on the landing page: one car on a jetty in Teluk Senja. The bay
// around it is a 360-degree view taken from the game itself, so the page needs
// neither the road nor the scenery files.
import * as T from 'three'
import {LightRig,common} from '../light.js'
import {vehicleData,skinReady,Motor,modelOf,garageCars} from '../motor.js'

const {sin,cos,min,max,abs,exp,PI,hypot,atan2,tan}=Math
const clamp=(x,a,b)=>min(b,max(a,x)),mix=(a,b,t)=>a+(b-a)*t
const ease=t=>{t=clamp(t,0,1);return t*t*(3-2*t)}
// Bearing of the jetty in the bay, and where the camera rests on each page.
const JETTY=1.6
const rest={home:{yaw:2.42,pitch:.1,fov:38},cars:{yaw:2.42,pitch:.12,fov:38}}
const HALF=5.2,FAR=150

const groundFragment=common+/*glsl*/`
uniform samplerCube probe;
uniform sampler2D mirrorMap,chip;
uniform vec2 screen;
uniform vec4 stand; // car position along the jetty, across it, half length, half width
varying vec3 vWorld,vPlace;
float box(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
void main(){
  vec3 V=normalize(cameraPosition-vWorld);
  float dist=length(cameraPosition-vWorld);
  vec2 p=vPlace.xz;
  vec4 broad=texture2D(fields,p*.031+.17),small=texture2D(fields,p*.23);
  vec4 grit=texture2D(chip,p*.47);
  float puddle=smoothstep(.50,.66,broad.g*.7+broad.r*.3+.10*small.g-.03);
  puddle*=1.-smoothstep(HALF_W-.9,HALF_W-.2,abs(p.x));
  vec3 base=vec3(.125,.128,.135)*(.62+.85*grit.g)*(.8+.4*small.b);
  // Slab joints every six metres, worn edge lines and a parking bay.
  float w=fwidth(p.y)+.002,joint=1.-smoothstep(.011,.011+w,abs(mod(p.y+3.,6.)-3.));
  base*=1.-.6*joint*(1.-smoothstep(25.,60.,dist));
  float wear=smoothstep(.25,.55,small.r+.35*grit.r);
  float line=1.-smoothstep(.06,.06+w,abs(abs(p.x)-(HALF_W-.62)));
  float bay=abs(box(p,vec2(1.55,3.05),.02));
  line=max(line,(1.-smoothstep(.045,.045+w,bay))*step(1.7,abs(p.y)));
  base=mix(base,vec3(.70,.69,.65)*(.75+.4*grit.g),line*wear*.9);
  float wet=mix(.34,1.,puddle);
  base*=mix(1.,.42,puddle);
  vec3 N=normalize(vec3((grit.r-.5)*.34,1.,(grit.b-.5)*.34));
  N=normalize(mix(N,vec3(0.,1.,0.),max(puddle*.985,smoothstep(14.,70.,dist)*.8)));
  float light=surfaceLight(vWorld,vec3(0.,1.,0.));
  // Soft darkness beneath the car, where neither sky nor sun arrives.
  vec2 q=vec2(p.x-stand.y,p.y-stand.x);
  float under=1.-smoothstep(-.62,.34,box(q,stand.wz,.42));
  float open=1.-.93*under;
  vec3 col=base*(ambientLight(N,vWorld)*1.15*open+keyLight*max(0.,dot(N,sun)*2.2)*light*open);
  float nv=max(.02,dot(N,V)),f=.035+.965*pow(1.-nv,5.);
  vec3 R=reflect(-V,N);R.y=abs(R.y);
  vec3 sky=textureLod(probe,R,mix(4.6,.6,puddle)).rgb;
  vec2 uv=gl_FragCoord.xy/screen+N.xz*vec2(.05,.09);
  float blur=mix(2.6,.25,puddle);
  vec4 car=textureLod(mirrorMap,uv,blur);
  float seen=smoothstep(.004,.034,car.a);
  vec3 image=mix(sky,car.rgb,seen);
  float strength=clamp(f*1.05+.05,0.,1.)*wet;
  col=mix(col,image,strength*mix(1.,open,.72*(1.-seen)));
  col+=keyLight*pow(max(0.,dot(R,sun)),mix(60.,900.,puddle))*mix(.25,1.6,puddle)*wet*light*open;
  col=aerial(col,vWorld);
  gl_FragColor=vec4(col,1.);
}`.replaceAll('HALF_W',HALF.toFixed(2))

const propFragment=common+/*glsl*/`
uniform samplerCube probe;
uniform float lampsOn;
varying vec3 vWorld,vNormal,vTone;
varying float vGlow;
void main(){
  vec3 V=normalize(cameraPosition-vWorld),N=normalize(vNormal);
  float light=surfaceLight(vWorld,N),low=.55+.45*smoothstep(-.3,.35,vWorld.y);
  vec3 col=vTone*(ambientLight(N,vWorld)*1.1*low+keyLight*max(0.,dot(N,sun))*light);
  float f=.04+.96*pow(1.-max(0.,dot(N,V)),5.);
  col=mix(col,textureLod(probe,reflect(-V,N),4.2).rgb,f*.42);
  col=mix(col,vec3(1.,.77,.42)*1.25,vGlow);
  gl_FragColor=vec4(aerial(col,vWorld),1.);
}`

// Kerb blocks painted black and white, lamp posts and the sides of the deck,
// joined into one mesh.
function jetty(){
  const parts=[]
  const add=(g,x,y,z,tone,glow=0)=>{g.translate(x,y,z);parts.push({g:g.index?g.toNonIndexed():g,tone,glow})}
  const block=new T.BoxGeometry(.28,.22,1.46)
  let n=0
  for(let z=-FAR;z<=FAR;z+=1.5,n++)for(const s of [-1,1])add(block.clone(),s*(HALF+.02),.11,z,n%2?[.045,.046,.05]:[.66,.65,.61])
  for(let z=-FAR+4;z<=FAR;z+=12)for(const s of [-1,1]){
    const x=s*(HALF+.36)
    add(new T.CylinderGeometry(.055,.075,.96,12),x,.48,z,[.10,.105,.115])
    add(new T.CylinderGeometry(.115,.115,.05,14),x,1.13,z,[.10,.105,.115])
    add(new T.CylinderGeometry(.075,.075,.14,14),x,1.03,z,[1,.8,.5],1)
  }
  for(const s of [-1,1]){
    add(new T.BoxGeometry(.7,.5,2*FAR),s*(HALF+.24),-.26,0,[.27,.265,.255])
    for(let z=-FAR+4;z<=FAR;z+=12)add(new T.CylinderGeometry(.42,.42,4,12),s*(HALF-.5),-2.4,z,[.2,.2,.2])
  }
  let count=0
  for(const p of parts)count+=p.g.attributes.position.count
  const pos=new Float32Array(count*3),nor=new Float32Array(count*3),tone=new Float32Array(count*4)
  let at=0
  for(const {g,tone:c,glow} of parts){
    pos.set(g.attributes.position.array,at*3);nor.set(g.attributes.normal.array,at*3)
    for(let i=0;i<g.attributes.position.count;i++)tone.set([...c,glow],(at+i)*4)
    at+=g.attributes.position.count
    g.dispose()
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(pos,3))
  g.setAttribute('normal',new T.BufferAttribute(nor,3))
  g.setAttribute('tone',new T.BufferAttribute(tone,4))
  return g
}

async function picture(url){
  const img=new Image()
  img.src=url
  await img.decode()
  return img
}
async function tile(url,anisotropy=4){
  const t=new T.Texture(await picture(url))
  t.wrapS=t.wrapT=T.RepeatWrapping
  t.anisotropy=anisotropy
  t.needsUpdate=true
  return {value:t}
}

export class Showroom{
  // region(page) returns the free rectangle, in CSS pixels, that the car fills.
  constructor(canvas,{coarse=false,reduced=false,region}){
    this.canvas=canvas
    this.region=region
    this.coarse=coarse
    this.reduced=reduced
    const r=this.r=new T.WebGLRenderer({canvas,antialias:true,alpha:false,stencil:false,powerPreference:'high-performance'})
    r.outputColorSpace=T.LinearSRGBColorSpace
    r.autoClear=false
    r.info.autoReset=true
    this.scene=new T.Scene()
    this.camera=new T.PerspectiveCamera(30,1.7,.12,900)
    this.mirrorCamera=new T.PerspectiveCamera()
    this.mirrorCamera.matrixAutoUpdate=this.mirrorCamera.matrixWorldAutoUpdate=false
    // Layers: 0 deck and props, 1 car, 2 sky.
    this.camera.layers.enableAll()
    this.data=new Map();this.cars=new Map()
    this.page='home'
    this.yaw=this.pitch=0;this.zoom=1;this.spin=0
    this.idle=0;this.clock=0;this.turn=0
    this.view={...rest.home,d:9,ox:0,oy:0}
    this.along=0;this.across=0;this.speed=0;this.roll=0
    this.move=null
    this.fast=1
  }
  async load(car,look){
    const size=this.coarse||this.canvas.clientWidth*devicePixelRatio<1100?'s':'l'
    const faces=['px','nx','py','ny','pz','nz']
    const [images,fields,beads,chip]=await Promise.all([
      Promise.all(faces.map(f=>picture('/landing/bay/'+size+'-'+f+'.webp'))),
      tile('/landing/bay/fields.webp'),tile('/landing/bay/beads.webp'),tile('/landing/bay/chip.webp',8),
      this.fetchCar(car)
    ])
    const probe=new T.CubeTexture(images)
    probe.generateMipmaps=true
    probe.minFilter=T.LinearMipmapLinearFilter
    probe.colorSpace=T.NoColorSpace
    probe.needsUpdate=true
    const rig=this.rig=new LightRig({fields,beads,chip})
    rig.style='sunset'
    rig.update(23800,0)
    const u=this.u=rig.u
    u.sun.value.set(-.451,.062,-.890).normalize()
    u.probe.value=probe
    u.damp.value=.3;u.rain.value=0;u.under.value=0;u.sight.value=2400
    u.stand={value:new T.Vector4(0,0,2.1,.86)}
    u.screen={value:new T.Vector2(1,1)}
    this.setupShadow()
    this.mirror=new T.WebGLRenderTarget(4,4,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,samples:0})
    u.mirrorMap.value=this.mirror.texture
    const sky=new T.Mesh(new T.BoxGeometry(2,2,2),new T.ShaderMaterial({uniforms:{probe:u.probe},side:T.BackSide,depthWrite:false,
      vertexShader:'varying vec3 vDir;void main(){vDir=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}',
      fragmentShader:'uniform samplerCube probe;varying vec3 vDir;void main(){gl_FragColor=vec4(textureCube(probe,vDir).rgb,1.);}'}))
    sky.frustumCulled=false;sky.renderOrder=5;sky.layers.set(2)
    const place=this.place=new T.Group()
    place.rotation.y=-JETTY
    const deck=new T.Mesh(new T.PlaneGeometry(HALF*2,FAR*2,1,1).rotateX(-PI/2),new T.ShaderMaterial({uniforms:u,fragmentShader:groundFragment,
      vertexShader:'varying vec3 vWorld,vPlace;void main(){vPlace=position;vec4 w=modelMatrix*vec4(position,1.);vWorld=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}'}))
    const props=this.props=new T.Mesh(jetty(),new T.ShaderMaterial({uniforms:u,fragmentShader:propFragment,
      vertexShader:'attribute vec4 tone;varying vec3 vWorld,vNormal,vTone;varying float vGlow;void main(){vTone=tone.rgb;vGlow=tone.a;vNormal=mat3(modelMatrix)*normal;vec4 w=modelMatrix*vec4(position,1.);vWorld=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}'}))
    deck.frustumCulled=props.frustumCulled=false
    place.add(deck,props)
    this.scene.add(sky,place)
    this.show(car,look)
    if(!this.reduced)this.arrive()
    this.resize()
    this.frame(0)
  }
  setupShadow(){
    const depth=new T.DepthTexture(1024,1024,T.UnsignedIntType)
    depth.compareFunction=T.LessEqualCompare
    depth.minFilter=depth.magFilter=T.LinearFilter
    this.shade=new T.WebGLRenderTarget(1024,1024,{depthTexture:depth,depthBuffer:true})
    const c=this.sunCamera=new T.OrthographicCamera(-6.5,6.5,6.5,-6.5,1,60)
    c.layers.set(1)
    this.shadeMaterial=new T.MeshDepthMaterial({side:T.DoubleSide})
    this.shadeMaterial.colorWrite=false
    const u=this.u
    u.shadeDepth.value=u.shadeLast.value=depth
    u.shadePixel.value=1/1024
  }
  fetchCar(id){
    if(!this.data.has(id)){
      const pending=vehicleData(modelOf(id)).then(async d=>{if(d.mapped)await skinReady(d.variant);return d})
      this.data.set(id,pending)
      pending.then(d=>pending.ready=d,()=>this.data.delete(id))
    }
    return this.data.get(id)
  }
  show(id,{tint,design}={}){
    const data=this.data.get(id).ready
    let car=this.cars.get(id)
    if(!car){
      // The sun is behind the car. Lift the sky's own light on the bodywork, as
      // a photographer would with a large white board beside the camera.
      car=new Motor(data,{...this.u,bounce:{value:new T.Vector3(.44,.385,.40)},keyLight:{value:new T.Vector3(1.6,.9,.5)}},common,garageCars[id].tint)
      // The game keeps a surface tag in alpha for its later passes. Here the
      // picture goes straight to the page, so it has to be opaque.
      const tagged='gl_FragColor=vec4(aerial(color,P),tag);'
      if(!car.material.fragmentShader.includes(tagged))throw new Error('Car shader changed')
      car.material.fragmentShader=car.material.fragmentShader.replace(tagged,'vec3 onPage=aerial(color,P)*1.6;onPage=max(mix(vec3(dot(onPage,vec3(.3,.59,.11))),onPage,1.3),0.);gl_FragColor=vec4(pow(onPage,vec3(1.45))*1.12,1.);')
      car.traverse(o=>{o.layers.set(1);o.frustumCulled=false})
      car.params.surfaceTag.value=.5
      car.params.coatState.value.set(.34,.0,.0,.03)
      car.params.sillState.value.set(0,0,0)
      this.cars.set(id,car)
    }
    if(this.car)this.car.removeFromParent()
    this.car=car;this.id=id
    if(tint!=null)car.setPaint(tint)
    car.setDesign(design)
    this.scene.add(car)
    data.body.computeBoundingBox()
    const b=data.body.boundingBox
    this.size={front:-b.min.z,back:b.max.z,top:b.max.y,side:max(b.max.x,-b.min.x)}
  }
  repaint({tint,design}){
    const next=this.move?.next
    if(next)Object.assign(next.look,{tint,design})
    if(!next||this.move.kind==='in'){this.car.setPaint(tint);this.car.setDesign(design)}
  }
  // The old car pulls away down the jetty, the new one drives up and brakes.
  change(id,look,{later}={}){
    const ready=this.fetchCar(id).then(()=>true,()=>false)
    if(this.reduced||document.hidden){ready.then(ok=>{if(ok&&later()){this.move=null;this.along=this.across=this.speed=0;this.show(id,look)}});return ready}
    const m={kind:this.move?.kind==='wait'?'wait':'out',t:0,from:this.along,v:max(2,this.speed),side:this.side(),next:{id,look,ok:null}}
    ready.then(ok=>{m.next.ok=ok})
    this.move=m
    return ready
  }
  arrive(){this.along=46;this.move={kind:'in',t:0,side:this.side()}}
  leave(){return new Promise(done=>{this.move={kind:'go',t:0,from:this.along,v:max(2,this.speed),side:this.side(),done}})}
  // Keep clear of the camera when it stands on the car's own path.
  side(){const y=this.view.yaw+this.yaw;return sin(y)>0?-1:1}
  drive(dt){
    const m=this.move
    this.pitchLoad=(this.pitchLoad||0)*exp(-6*dt)
    if(!m){this.speed=0;this.brake=0;return}
    m.t+=dt
    if(m.kind==='out'||m.kind==='go'){
      const a=m.kind==='go'?26:46
      this.speed=m.v+a*m.t
      this.along=m.from-(m.v*m.t+.5*a*m.t*m.t)
      this.pitchLoad=mix(this.pitchLoad,.022,1-exp(-14*dt));this.brake=0
      if(m.kind==='go'){if(m.t>.95&&m.done){m.done();m.done=null}}
      else if(m.t>1.15){m.kind='wait';m.t=0;this.car.visible=false}
    }
    if(m.kind==='wait'){
      if(m.next.ok===false){this.along=46;this.car.visible=true;m.kind='in';m.t=0;m.next=null}
      else if(m.next.ok){
        this.show(m.next.id,m.next.look);this.car.visible=true
        m.kind='in';m.t=0;m.next=null;this.yaw*=.35
      }
      this.along=46
    }
    if(m.kind==='in'){
      const T0=1.55,k=clamp(m.t/T0,0,1),s=46*(1-k)**3
      this.speed=138*(1-k)**2/T0
      this.along=s;this.across=m.side*2.3*ease(s/30)
      this.brake=k>.25&&k<1?1:0
      this.pitchLoad=mix(this.pitchLoad,-.024*ease((k-.2)*3),1-exp(-12*dt))
      if(k===1){this.move=null;this.across=0}
    }
  }
  // Pointer input, in radians and zoom factors.
  drag(dx,dy,dt){
    this.yaw-=dx*.0085;this.pitch=clamp(this.pitch+dy*.0052,-.11,.62)
    this.spin=mix(this.spin,-dx*.0085/max(.008,dt),.5)
    this.idle=0
  }
  pinch(f){this.zoom=clamp(this.zoom*f,.62,1.5);this.idle=0}
  home(){this.yaw=this.pitch=this.spin=0;this.zoom=1;this.turn=0}
  setPage(page){if(page!==this.page){this.page=page;this.zoom=1;this.yaw=atan2(sin(this.yaw+this.turn),cos(this.yaw+this.turn));this.turn=0}}
  resize(){
    const w=this.canvas.clientWidth,h=this.canvas.clientHeight
    if(!w||!h)return
    const ratio=min(devicePixelRatio,this.coarse?1.6:1.75)*this.fast
    this.r.setPixelRatio(ratio)
    this.r.setSize(w,h,false)
    this.w=w;this.h=h
    const scale=ratio*.5
    this.mirror.setSize(max(2,w*scale|0),max(2,h*scale|0))
    this.u.screen.value.set(w*ratio,h*ratio)
  }
  place3(x,y,z,out){return out.set(x,y,z).applyAxisAngle(up,-JETTY)}
  aim(dt){
    const v=this.view,goal=rest[this.page]??rest.home,tall=this.w<this.h?.24:0,ease1=dt?1-exp(-5*dt):1
    v.yaw+=(goal.yaw-tall-v.yaw)*ease1;v.pitch+=(goal.pitch-v.pitch)*ease1
    const sway=this.reduced?0:1
    const yaw=v.yaw+this.yaw+this.turn+sway*.05*sin(this.clock*.21),pitch=clamp(v.pitch+this.pitch+sway*.012*sin(this.clock*.33),.035,.8)
    const c=this.camera,box=this.region(this.page),w=this.w,h=this.h
    const {front,back,top,side}=this.size
    c.clearViewOffset();c.aspect=w/h
    // Take the same lens to every shape of screen: the car's own box decides.
    const bw=max(90,box.r-box.l),bh=max(70,box.b-box.t)
    c.fov=v.fov;c.updateProjectionMatrix()
    const mid=this.place3(0,top*.46,(back-front)/2,centre)
    const dir=this.place3(sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch),ray)
    const span=d=>{
      c.position.copy(mid).addScaledVector(dir,d);c.lookAt(mid);c.updateMatrixWorld()
      let l=9,r=-9,t=-9,b=9
      for(const x of [-side,side])for(const y of [0,top])for(const z of [-front,back]){
        this.place3(x,y,z,corner).project(c)
        l=min(l,corner.x);r=max(r,corner.x);b=min(b,corner.y);t=max(t,corner.y)
      }
      return [l,r,t,b]
    }
    let d=v.d,s
    for(let i=0;i<4;i++){
      s=span(d)
      const need=max((s[1]-s[0])*w/2/bw,(s[2]-s[3])*h/2/bh)
      d*=need/.97
      d=clamp(d,3,40)
    }
    // A car seen end-on would swell to fill the frame. Hold it nearer to the
    // distance of its longest side.
    const full=(front+back+.3)/2/tan(v.fov*PI/360)/(bw/h)/.97
    d=max(d,min(full,d*1.9)*.74)
    v.d+=(d-v.d)*(dt?1-exp(-4*dt):1)
    s=span(v.d*this.zoom)
    const ox=(s[0]+s[1])/4*w+w/2-(box.l+box.r)/2,oy=h/2-(s[2]+s[3])/4*h-(box.t+box.b)/2
    v.ox+=(ox-v.ox)*(dt?1-exp(-9*dt):1);v.oy+=(oy-v.oy)*(dt?1-exp(-9*dt):1)
    c.setViewOffset(w,h,v.ox,v.oy,w,h)
    if(this.move?.kind==='go'){
      // Follow a little way as it pulls off, looking after it.
      const k=ease(this.move.t/1.1)
      this.place3(this.across*.5,.7,this.along*.6*k,look)
      c.lookAt(look.lerp(mid,1-k))
    }
    c.updateMatrixWorld()
    this.u.eyePos.value.copy(c.position)
  }
  frame(dt){
    if(!this.w)return
    this.clock+=dt
    this.idle+=dt
    if(!this.held){
      this.yaw+=this.spin*dt;this.spin*=exp(-2.8*dt)
      if(this.page==='cars'&&!this.reduced&&this.idle>4&&!this.move)this.turn+=dt*.2*min(1,this.idle-4)
      if(this.page==='home'&&this.idle>6){const k=exp(-.8*dt);this.yaw=atan2(sin(this.yaw),cos(this.yaw))*k;this.pitch*=k;this.zoom=1+(this.zoom-1)*k}
    }
    this.drive(dt)
    const car=this.car,u=this.u,r=this.r
    this.roll+=this.speed*dt/car.data.radius
    this.place3(this.across,0,this.along,car.position)
    const steer=this.move?.kind==='in'?-this.across*.05:0
    car.rotation.set(0,-JETTY+steer*.8,0)
    const bob=this.pitchLoad||0
    car.pose(this.roll,steer,bob,0,-abs(bob)*.2,this.brake||0,.95,0,this.roll,null,{vel:this.speed})
    car.updateAero?.({time:this.clock,vel:this.speed,brake:this.brake||0})
    u.clock.value=this.clock
    u.playerPos.value.copy(car.position)
    this.place3(0,0,-1,u.playerDir.value)
    u.stand.value.set(this.along+(this.size.back-this.size.front)/2,this.across,(this.size.front+this.size.back)/2-.12,this.size.side-.1)
    if(!car.visible)u.stand.value.x=900
    this.scene.updateMatrixWorld()
    this.aim(dt)
    // Shadow. The sun is lifted a little, as in the game, to keep it short.
    const s=this.sunCamera
    ray.copy(u.sun.value);ray.y=.36;ray.normalize()
    s.position.copy(car.position).addScaledVector(ray,30);s.lookAt(car.position);s.updateMatrixWorld()
    u.shadeVP.value.multiplyMatrices(s.projectionMatrix,s.matrixWorldInverse)
    this.scene.overrideMaterial=this.shadeMaterial
    r.setRenderTarget(this.shade);r.clear();r.render(this.scene,s)
    this.scene.overrideMaterial=null
    // Mirror image of the car and kerbs in the wet deck.
    // The same view with the world turned upside down, so that each reflected
    // point lands on the very pixel of the deck that shows it.
    const c=this.camera,m=this.mirrorCamera
    m.layers.disableAll();m.layers.enable(1)
    m.projectionMatrix.copy(c.projectionMatrix);m.projectionMatrixInverse.copy(c.projectionMatrixInverse)
    m.matrixWorldInverse.copy(c.matrixWorldInverse).multiply(flip)
    m.matrixWorld.copy(m.matrixWorldInverse).invert()
    r.setClearColor(0,0)
    r.setRenderTarget(this.mirror);r.clear();r.render(this.scene,m)
    r.setRenderTarget(null);r.clear();r.render(this.scene,c)
  }
  run(){
    if(this.looping)return
    this.looping=true
    let last=performance.now(),slow=0,frames=0
    const step=now=>{
      if(!this.looping)return
      requestAnimationFrame(step)
      const gap=now-last
      if(gap<6)return
      last=now
      this.frame(min(.05,gap/1000))
      // Give a struggling phone fewer pixels rather than a stutter.
      if(++frames>20){slow+=gap>30?1:gap<20?-.5:0;slow=max(0,slow);if(slow>25&&this.fast>.55){this.fast*=.8;slow=0;this.resize()}}
    }
    requestAnimationFrame(step)
  }
  stop(){this.looping=false}
}
const up=new T.Vector3(0,1,0),centre=new T.Vector3(),ray=new T.Vector3(),corner=new T.Vector3(),look=new T.Vector3()
const flip=new T.Matrix4().makeScale(1,-1,1)
