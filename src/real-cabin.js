import * as T from 'three'
import {asset,binary} from './asset.js'
import {common} from './light.js'
import {cabinSun} from './cabin-light.js'
import {makeScreens} from './real-screens.js'

// The crossover and the rally hatchback bring their own interiors, taken from
// the same models as their bodies by tools/garage/cabin.mjs. The three older
// cars keep the modelled compartments in cockpit.js.
export const realCabins=new Set([7,8])
const names=['eyeX','eyeY','eyeZ','x','y','z','phi','radius','y0','rise','low','high','z0','z1','z2','z3','z4','roof','roofX','roofZ']

export function unpackCabin(buffer){
  const head=new DataView(buffer)
  if(head.getUint32(0,true)!==0x314e4243)throw Error('Rebuild the cabin with tools/garage/cabin.mjs')
  const shape={}
  names.forEach((n,i)=>{shape[n]=head.getFloat32(4+4*i,true)})
  let at=4+4*names.length
  const mesh=()=>{
    const n=head.getUint32(at,true),count=head.getUint32(at+4,true);at+=8
    const packed=new Int16Array(buffer,at,n*4);at+=n*8
    const position=new Float32Array(3*n)
    for(let i=0;i<n;i++)for(let j=0;j<3;j++)position[3*i+j]=packed[4*i+j]/12000
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.BufferAttribute(position,3))
    g.setAttribute('normal',new T.BufferAttribute(new Int8Array(buffer,at,n*4),4,true));at+=n*4
    g.setAttribute('tint',new T.BufferAttribute(new Uint8Array(buffer,at,n*4),4,true));at+=n*4
    g.setAttribute('look',new T.BufferAttribute(new Uint8Array(buffer,at,n*4),4));at+=n*4
    g.setAttribute('uv',new T.BufferAttribute(new Uint16Array(buffer,at,n*2),2,true));at+=n*4
    g.setIndex(new T.BufferAttribute(new Uint32Array(buffer,at,count),1));at+=count*4
    return g
  }
  shape.cabin=mesh();shape.wheel=mesh()
  return shape
}
// Point on the windscreen: u across from -1 to 1, t from the scuttle to the roof.
export function glassPoint(c,u,t,out=new T.Vector3()){
  const x=u*(c.low+(c.high-c.low)*t)
  return out.set(x,c.y0+c.rise*t,c.z0+c.z1*t+c.z2*t*t+c.z3*x*x+c.z4*x*x*t)
}
// A pane with the same texture coordinates as the game's own glass, so rain,
// cleared arcs and cracks all fall where they should.
export function makePane(c,across=28,up=14){
  const n=(across+1)*(up+1),position=new Float32Array(3*n),uv=new Float32Array(2*n),finish=new Float32Array(3*n),index=[],p=new T.Vector3()
  for(let j=0,k=0;j<=up;j++)for(let i=0;i<=across;i++,k++){
    const s=i/across,t=j/up
    glassPoint(c,2*s-1,t,p).toArray(position,3*k)
    uv[2*k]=s;uv[2*k+1]=t;finish.set([28,1,0],3*k)
    if(i<across&&j<up)index.push(k,k+1,k+across+2,k,k+across+2,k+across+1)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(position,3))
  g.setAttribute('uv',new T.BufferAttribute(uv,2))
  g.setAttribute('finish',new T.BufferAttribute(finish,3))
  g.setIndex(index);g.computeVertexNormals()
  return g
}
// The blades of the older cars, carried over to the other glass.
export function takeWipers(source){
  const f=source.attributes.finish.array,index=source.index.array,map=new Map(),list=[],order=[]
  for(let i=0;i<index.length;i+=3){
    const m=f[3*index[i]]
    if(m<40||m>43)continue
    for(let j=0;j<3;j++){const v=index[i+j];if(!map.has(v)){map.set(v,order.length);order.push(v)}list.push(map.get(v))}
  }
  const g=new T.BufferGeometry()
  for(const name of ['position','normal','uv','finish']){
    const a=source.attributes[name],size=a.itemSize,array=new a.array.constructor(order.length*size)
    order.forEach((v,k)=>{for(let j=0;j<size;j++)array[k*size+j]=a.array[v*size+j]})
    g.setAttribute(name,new T.BufferAttribute(array,size,a.normalized))
  }
  g.setIndex(list)
  return g
}

const varyings=/*glsl*/`
  varying vec2 st;
  varying vec3 place,localPos,worldPos,worldNormal,ray,colour;
  varying float sunlight,occ,gloss;
  flat varying int kind;
`
const vertex=common+varyings+/*glsl*/`
  uniform mat3 carInverse;
  uniform vec3 cabinEye;
  #ifdef BLADE
  uniform vec4 screenA,screenB;
  uniform float screenC,sweep;
  attribute vec3 finish;
  vec3 oldRail(vec2 xy){
    float u=xy.x/.815,t=xy.y/.974,crown=sin(3.14159265*t);
    return vec3(u*(.815-.197*t),mix(.773+.058*u*u,1.331-.061*u*u,t)+.009*crown,
      -mix(1.02-.409*u*u,.19-.18*u*u,t)-.029*crown);
  }
  vec3 newRail(vec2 xy){
    float u=xy.x/.815,t=xy.y/.974,x=u*mix(screenA.z,screenA.w,t);
    return vec3(x,screenA.x+screenA.y*t,screenB.x+screenB.y*t+screenB.z*t*t+screenB.w*x*x+screenC*x*x*t);
  }
  vec2 blade(vec2 arm,bool driver,float amount){
    float a=driver?.037+amount*1.584:.012+amount*1.271;
    return (driver?vec2(-.652,.012):vec2(-.042,.002))+mat2(cos(a),sin(a),-sin(a),cos(a))*arm;
  }
  #else
  attribute vec4 tint,look;
  #endif
  void main(){
    #ifdef BLADE
    int id=int(finish.x+.5);
    bool driver=id==40||id==42;
    vec3 p=newRail(blade(uv,driver,sweep))+position-oldRail(blade(uv,driver,0.));
    p.z-=.006;
    st=vec2(0.);colour=vec3(.05);occ=1.;gloss=.35;kind=0;
    #else
    vec3 p=position;
    st=uv;colour=tint.rgb;occ=look.z/255.;gloss=look.y/255.;kind=int(look.x+.5);
    #endif
    vec4 eyeSpace=modelViewMatrix*vec4(p,1.);
    localPos=p;
    worldPos=(modelMatrix*vec4(p,1.)).xyz;
    worldNormal=mat3(modelMatrix)*normal;
    ray=transpose(mat3(viewMatrix))*eyeSpace.xyz;
    place=carInverse*ray+cabinEye;
    vec3 n=dot(worldNormal,ray)>0.?-worldNormal:worldNormal;
    sunlight=surfaceLight(worldPos,safeNorm(n));
    gl_Position=projectionMatrix*eyeSpace;
  }
`
const fragment=common+varyings+cabinSun+/*glsl*/`
  uniform samplerCube probe;
  uniform mat3 carInverse;
  uniform vec4 crashLight;
  uniform vec3 paintRGB,tunnelHue,roofBox;
  uniform vec4 screenA,screenB;
  uniform float screenC,odometer,damp;
  uniform sampler2D rearView,hideMap,skinMap,clusterMap,centreMap;
  vec3 mirror(vec3 V,vec3 N){
    vec2 p=st-.5;
    bool wing=abs(place.x)>.5,left=place.x<0.;
    vec2 centre=wing?vec2(left?.707:.293,.486):vec2(.5,.501);
    vec2 scale=wing?vec2(.44,.77):vec2(.853,.795);
    vec3 col=texture2D(rearView,centre+vec2(-p.x,p.y)*scale*(1.+dot(p,p)*(wing?.128:.055))).rgb;
    return col*vec3(.84,.885,.92)+.03*textureLod(probe,reflect(-V,N),2.).rgb;
  }
  void main(){
    vec3 V=-safeNorm(ray),N=safeNorm(worldNormal);
    if(dot(V,N)<0.)N=-N;
    vec3 R=reflect(-V,N);
    float nv=sat(dot(V,N)),fr=pow(1.-nv,5.);
    if(kind==2||kind==3){
      // Lit screens, dimmed at night and with a faint window reflection.
      vec3 screen=kind==2?texture2D(clusterMap,st,-.4).rgb:texture2D(centreMap,st,-.4).rgb;
      vec3 sheen=textureLod(probe,R,3.).rgb*(.018+.2*fr);
      gl_FragColor=vec4(screen*mix(.96,.62,max(under,.6*dusk))+sheen,.04);
      return;
    }
    if(kind==4){gl_FragColor=vec4(mirror(V,N),.04);return;}
    vec3 base=colour;
    float shine=gloss,metal=kind==1?1.:0.;
    bool painted=kind==7;
    if(kind==5){
      vec4 skin=texture2D(skinMap,st);
      painted=skin.a>.75;
      base=painted?paintRGB*skin.r*1.12:skin.rgb*1.22+.018;
      if(painted)shine=.8;
    }else if(painted)base=paintRGB;
    // Is this point outside the glass, such as the bonnet or a door mirror?
    float t=(place.y-screenA.x)/screenA.y;
    float x=min(abs(place.x),screenA.z);
    float pane=screenB.x+screenB.y*t+screenB.z*t*t+(screenB.w+screenC*t)*x*x;
    float outdoors=max(smoothstep(.0,.05,pane-place.z-.03),smoothstep(.0,.05,abs(place.x)-screenA.z-.075));
    // The roof keeps the sun off everything but what the windows let in.
    vec3 S=carInverse*sun;
    vec2 lid=place.xz+S.xz*(roofBox.x-place.y)/max(.02,S.y);
    float roof=(1.-smoothstep(roofBox.y-.05,roofBox.y+.05,abs(lid.x)))*smoothstep(roofBox.z-.05,roofBox.z+.05,lid.y);
    float open=max(outdoors,1.-roof);
    float nl=max(dot(N,sun),0.);
    float trans=outdoors<.5&&open>.001&&sunlight>.003?sunThroughTrim(place,carInverse*N,nl):1.;
    float lit=sunlight*(.02+.98*open)*trans;
    vec3 n=carInverse*N;
    // Hide grain and moulded plastic, in metres on the part itself.
    vec2 g=localPos.xy*vec2(1.,.93)+localPos.z*vec2(.46,.84);
    vec4 grain=texture2D(hideMap,g*(kind==8?11.:7.),-.2);
    if(kind!=1&&!painted&&kind!=5){
      float near=1.-smoothstep(.0012,.0045,max(length(dFdx(g)),length(dFdy(g))));
      base*=1.+near*((grain.a-.5)*.3+(grain.b-.742)*(kind==8?.4:.16));
    }
    // Light from the windows: strongest on what faces the glass.
    float depth=smoothstep(.5,1.05,place.y);
    float fore=sat(dot(n,normalize(vec3(0.,.62,-.78)))),side=sat(abs(n.x)*.8+.35*n.y),back=sat(dot(n,normalize(vec3(0.,.5,.86))));
    float window=.86+.95*fore+.66*side+.72*back+.55*depth;
    vec3 ambient=ambientLight(N,worldPos)*mix(window,1.05,outdoors);
    vec3 sky=carInverse*R;
    vec3 glint=textureLod(probe,R,5.2-4.7*shine).rgb;
    // Inside, a reflection only finds the sky through a window.
    float view=smoothstep(-.12,.3,sky.y)*(1.-smoothstep(.55,.9,sky.y));
    glint*=mix(.12+.7*view,1.,outdoors);
    float spec=metal>0.?.62:painted?.05+.9*fr:mix(.03,.075,shine)+fr*(.12+.5*shine);
    vec3 col=base*(ambient+keyLight*nl*lit)*(1.-.62*metal);
    col+=glint*(metal>0.?base*spec:vec3(spec));
    float nh=sat(dot(N,safeNorm(sun+V)));
    col+=keyLight*lit*(pow(nh,12.+260.*shine*shine)*(.04+.5*shine*shine));
    if(kind==8)col+=ambient*base*.55*pow(1.-nv,2.);
    if(kind==6)col=colour*(.55+.5*max(under,dusk))+.04*glint;
    float night=max(under,.42*dusk);
    // The screens light the dash and the rim after dark.
    vec3 toScreen=vec3(.36,roofBox.x-.46,screenB.x+.62)-place;
    col+=vec3(.45,.62,.8)*base*night*.1*sat(1.-3.*dot(toScreen,toScreen))*(1.-outdoors);
    vec3 heat=crashLight.xyz-worldPos;
    col+=vec3(.921,.322,.076)*(base+.126)*crashLight.w/(2.4+dot(heat,heat));
    if(under>.01){
      float lamp=.5-.5*cos(.7853981634*(odometer+dot(worldPos-playerPos,playerDir)));
      col+=tunnelHue*under*base*(.188+.349*lamp)*(.43+.61*sat(.49+.51*N.y))*mix(.68,1.18,outdoors);
    }
    col*=mix(.36,1.,occ);
    gl_FragColor=vec4(max(col,vec3(.009)),.04);
  }
`
export const realShaders={vertex,fragment}

export function makeRealCabins(units,oldCabin){
  const blank=new T.DataTexture(new Uint8Array([20,20,20,128]),1,1)
  blank.needsUpdate=true
  const screens=makeScreens()
  const own={
    skinMap:{value:blank},clusterMap:{value:blank},centreMap:{value:blank},
    screenA:{value:new T.Vector4()},screenB:{value:new T.Vector4()},screenC:{value:0},roofBox:{value:new T.Vector3()}
  }
  const uniforms={...units,...own}
  const trim=new T.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader:fragment,side:T.DoubleSide})
  trim.name='Real cabin'
  const blade=new T.ShaderMaterial({uniforms,vertexShader:'#define BLADE\n'+vertex,fragmentShader:fragment,side:T.DoubleSide})
  blade.name='Real cabin | wipers'
  const ready=new Map(),pending=new Map()
  let blades=null
  async function fetchCabin(variant){
    const response=await binary('./models/cabin-'+variant+'.bin')
    if(!response.ok)throw Error('Cabin data unavailable')
    let buffer=await response.arrayBuffer()
    if(new Uint8Array(buffer)[0]===31)buffer=await new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    const shape=unpackCabin(buffer)
    shape.glass=makePane(shape)
    shape.wipers=blades??=takeWipers(oldCabin)
    shape.skin=blank
    shape.grip=variant===7?0:2
    if(variant===8&&typeof Image!=='undefined'){
      shape.skin=await new T.TextureLoader().loadAsync(asset('./surface/cabin-8.webp'))
      shape.skin.name='Rally cabin';shape.skin.flipY=false;shape.skin.premultiplyAlpha=false
      shape.skin.anisotropy=4;shape.skin.colorSpace=T.NoColorSpace
    }
    ready.set(variant,shape)
    return shape
  }
  function load(variant){
    if(!realCabins.has(variant))return Promise.resolve(null)
    if(!pending.has(variant)){
      const job=fetchCabin(variant)
      pending.set(variant,job)
      job.catch(()=>pending.delete(variant))
    }
    return pending.get(variant)
  }
  function wear(shape,variant){
    own.screenA.value.set(shape.y0,shape.rise,shape.low,shape.high)
    own.screenB.value.set(shape.z0,shape.z1,shape.z2,shape.z3)
    own.screenC.value=shape.z4
    own.roofBox.value.set(shape.roof,shape.roofX,shape.roofZ)
    own.skinMap.value=shape.skin
    own.clusterMap.value=variant===7?screens.cluster:screens.rally
    own.centreMap.value=screens.centre
  }
  return {trim,blade,ready,load,wear,update:screens.update}
}
