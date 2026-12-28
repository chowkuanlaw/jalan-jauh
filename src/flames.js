// Nitro flames behind any car, and the light bars on the police.
import * as T from 'three'
const {max,min,sin}=Math
const flameVertex='varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}'
const flameFragment=`varying vec2 q;uniform float power,time,seed;
void main(){
  float along=q.y,x=abs(q.x-.5)*2.;
  float lick=sin(along*19.-time*61.+seed)*.11+sin(along*37.-time*97.)*.06;
  float edge=(1.-along)*(1.-along*.35)*(.82+lick);
  float a=smoothstep(edge,edge*.25,x)*(1.-smoothstep(.55,1.,along));
  vec3 c=mix(vec3(.95,.98,1.),mix(vec3(.18,.62,1.),vec3(.95,.38,.12),smoothstep(.35,.95,along)),smoothstep(.02,.42,along+x*.3));
  gl_FragColor=vec4(c*a*power*1.5,1.);
}`
export class Flames{
  constructor(scene){
    this.scene=scene;this.pool=new Map();this.bars=new Map()
    // Two crossed sheets, one unit long, pointing back from the exhaust.
    const p=[],u=[],i=[]
    for(const k of [0,1]){
      const n=p.length/3,w=.5
      for(const [a,b] of [[-w,0],[w,0],[w,1],[-w,1]]){p.push(k?0:a,k?a:0,b);u.push(a+.5,b)}
      i.push(n,n+1,n+2,n,n+2,n+3)
    }
    this.sheet=new T.BufferGeometry()
    this.sheet.setAttribute('position',new T.Float32BufferAttribute(p,3));this.sheet.setAttribute('uv',new T.Float32BufferAttribute(u,2));this.sheet.setIndex(i)
    this.lamp=new T.BoxGeometry(.5,.1,.2);this.halo=new T.PlaneGeometry(2.6,1.5);this.base=new T.BoxGeometry(1.16,.05,.24)
    this.dark=new T.MeshBasicMaterial({color:0x101216})
  }
  jets(car){
    let g=this.pool.get(car)
    if(!g){
      g=new T.Group();g.visible=false
      const u={power:{value:0},time:{value:0},seed:{value:Math.random()*9}}
      const m=new T.ShaderMaterial({uniforms:u,vertexShader:flameVertex,fragmentShader:flameFragment,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending})
      for(const x of [-.5,.5]){const f=new T.Mesh(this.sheet,m);f.position.x=x;g.add(f)}
      g.userData.u=u;g.renderOrder=130
      g.traverse(o=>o.layers.set(5))
      this.scene.add(g);this.pool.set(car,g)
    }
    return g
  }
  fire(car,on,time,formula){
    if(!on&&!this.pool.has(car))return
    const g=this.jets(car)
    g.visible=on>.02&&car.visible
    if(!g.visible)return
    const box=car.data.box??=rear(car.data)
    g.position.copy(car.position);g.quaternion.copy(car.quaternion)
    g.translateZ(box.z-.06);g.translateY(formula?.42:.34)
    g.children.forEach((f,i)=>{f.position.x=(i?1:-1)*(formula?.12:box.x*.52);f.scale.set(.34,.34,.5+on*(1.25+.25*sin(time*47+i)))})
    g.userData.u.power.value=min(1,on*1.4);g.userData.u.time.value=time
  }
  police(t,car,time){
    let g=this.bars.get(t)
    if(!g){
      g=new T.Group()
      const glow=(color,wide)=>new T.ShaderMaterial({uniforms:{color:{value:new T.Color(color)},power:{value:1}},transparent:wide,depthWrite:!wide,side:T.DoubleSide,blending:wide?T.AdditiveBlending:T.NormalBlending,
        vertexShader:'varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:'varying vec2 q;uniform vec3 color;uniform float power;void main(){'+(wide?'float a=max(0.,1.-length(q));gl_FragColor=vec4(color*a*a*power*.8,1.);':'gl_FragColor=vec4(mix(color*.25,mix(color,vec3(1.),.35),power),1.);')+'}'})
      g.add(new T.Mesh(this.base,this.dark))
      for(const [x,c] of [[-.3,0xff1522],[.3,0x1a55ff]]){
        const m=new T.Mesh(this.lamp,glow(c,false)),h=new T.Mesh(this.halo,glow(c,true))
        m.position.set(x,.07,0);h.position.set(x,.1,0);h.renderOrder=131
        g.add(m,h)
      }
      g.traverse(o=>o.layers.set(5))
      this.scene.add(g);this.bars.set(t,g)
    }
    const box=car.data.box??=rear(car.data),beat=Math.floor(time*7+t.siren)%4,off=t.wrecked&&t.wreckTime>1
    g.position.copy(car.position);g.quaternion.copy(car.quaternion);g.translateY(box.y+.03);g.translateZ(box.roof)
    for(const k of [0,1]){const p=off?0:(k?beat>1:beat<2)?1:.08;g.children[1+k*2].material.uniforms.power.value=p;g.children[2+k*2].material.uniforms.power.value=p}
    g.userData.seen=this.stamp
  }
  update(s,car,traffic,time){
    this.stamp=(this.stamp??0)+1
    this.fire(car,s.nitroOn||0,time,s.formula)
    const live=new Set([car])
    for(const [t,c] of traffic){
      live.add(c)
      this.fire(c,t.nitroOn||0,time+t.phase,t.formula)
      if(t.police)this.police(t,c,time)
    }
    for(const [c,g] of this.pool)if(!live.has(c))g.visible=false
    for(const [t,g] of this.bars)if(g.userData.seen!==this.stamp){
      g.removeFromParent();this.bars.delete(t)
      for(const m of g.children)if(m.material!==this.dark)m.material.dispose()
    }
  }
}
// The tail, half width and roof of a body, read from its own mesh.
function rear(data){
  data.body.computeBoundingBox()
  const b=data.body.boundingBox,p=data.body.attributes.position.array
  let y=0,sum=0,n=0
  for(let i=0;i<p.length;i+=3)y=max(y,p[i+1])
  for(let i=0;i<p.length;i+=3)if(p[i+1]>y-.05){sum+=p[i+2];n++}
  return {z:b.max.z,x:b.max.x,y,roof:n?sum/n:0}
}
