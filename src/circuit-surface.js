// Everything the circuit is painted with: tarmac, kerbs, run-off, terrain,
// the trackside structures and the trees around them.
import * as T from 'three'
import {common} from './light.js'
import {glint} from './surface.js'
import {LINE,STAGE} from './route.js'
import {onCity} from './venue.js'
const city=onCity?'#define CITY\n':''

const project=/*glsl*/`
  vec3 eyeRelative=mat3(viewMatrix)*(P-cameraPosition);
  gl_Position=projectionMatrix*vec4(eyeRelative,1.);`

// ---- the track itself. place = lateral metres, lap distance.
const trackVertex=/*glsl*/`
invariant gl_Position;
attribute vec2 place;
attribute vec4 edges,sides;
varying vec3 P,N;
varying vec2 coord;
varying vec4 vEdges,vSides;
void main(){
  P=position;N=normal;coord=place;vEdges=edges;vSides=sides;
  ${project}
}`
// edges: half width left, right, kerb left, right.
// sides: distance to the barrier left, right, racing line, braking.
const trackFragment=city+glint+/*glsl*/`
varying vec3 P,N;
varying vec2 coord;
varying vec4 vEdges,vSides;
uniform sampler2D chip,weather,mirrorMap;
uniform mat4 mirrorVP;
uniform float damp,rain;
const float GRID=${LINE.toFixed(1)},LAP=${STAGE.toFixed(1)};
float band(float x,float half_,float w){return 1.-smoothstep(half_-w*.5,half_+w*.5,abs(x));}
void main(){
  vec3 norm=normalize(N);
  vec3 v=cameraPosition-P;
  float dist=length(v);
  v/=dist;
  float side=step(0.,coord.x);
  float lane=abs(coord.x);
  float hw=mix(vEdges.x,vEdges.y,side),kerb=mix(vEdges.z,vEdges.w,side),wall=mix(vSides.x,vSides.y,side);
  float beyond=lane-hw,d=coord.y;
  vec2 uv=coord;
  float fw=max(.002,fwidth(coord.x)),fd=max(.002,fwidth(d));
  vec4 rock=texture2D(chip,uv*.359);
  vec4 grit=texture2D(chip,uv*vec2(.129,.166)+.418);
  vec4 top=texture2D(weather,uv*vec2(.087,.071));
  vec4 shape=texture2D(fields,uv*vec2(.044,.018));
  vec4 broad=texture2D(fields,P.xz*.0061);
  float fine=(rock.b-.5)*.8+(grit.b-.5)*.58;
  float large=(top.r-.5)*.55+(shape.z-.5)*.45;
  float lip=1.25*kerb;
  float onKerb=step(.05,kerb)*smoothstep(-fw*.5,fw*.5,beyond)*(1.-smoothstep(lip-fw*.5,lip+fw*.5,beyond));
  // A green painted strip behind each kerb, then grass, then the gravel bed.
  float strip=step(.05,kerb)*smoothstep(lip-fw*.5,lip+fw*.5,beyond)*(1.-smoothstep(lip+1.1-fw,lip+1.1+fw,beyond));
  float off=smoothstep(-fw*.5,fw*.5,beyond+.02*fine);
  float room=wall-hw;
  float ragged=(shape.x-.5)*2.6+(broad.y-.5)*3.;
  float gravel=smoothstep(13.,17.,room)*smoothstep(5.9,6.5,beyond+ragged*.4)*(1.-smoothstep(wall-hw-2.6,wall-hw-1.7,beyond+ragged*.2));
  float grass=off*(1.-onKerb)*(1.-strip)*(1.-gravel);
  float hard=1.-max(grass,gravel);

  // Racing line: rubber laid by every lap, darkest where cars brake.
  float rubber=exp(-sq((coord.x-vSides.z)/1.75))*(.55+.45*shape.y);
  float marks=vSides.w*exp(-sq((abs(coord.x-vSides.z)-.78)/.24))*smoothstep(.42,.7,texture2D(fields,vec2(coord.x*.31,d*.0047)).g);
  float wear=smoothstep(.2,.8,shape.z+.25*shape.x);
  float wet=damp;
  float water=top.g*.95+shape.y*.39+.074*fine-rubber*.05;
  float puddle=smoothstep(.70,.86,water+.045*rain)*wet*hard*(1.-onKerb*.6);
  float moisture=wet*sat(.28+water*.56+fine*.06)*mix(.25,1.,hard);
  float rough=sat(.643-.31*moisture-.321*puddle);
  float shading=staticShadow(P+norm*.046+sun*.036);
  float shadow=shading*shading;
  vec3 amb=bounce*(.847+.306*norm.y+.055*norm.x);
  vec3 sunColor=keyLight*(.32+.41*max(0.,dot(norm,sun)));

  vec3 base=vec3(.317,.316,.321)*(1.+.10*(broad.x-.5))+large*.09+fine*.2;
  // Repaved lengths differ slightly in tone.
  base*=.965+.07*step(.5,hash21(vec2(floor(d/173.),3.)));
  base*=1.-.34*rubber*hard-.3*marks*hard-.05*wear;
  float grain=large+fine;
  // White edge lines, broken over the pit entry and exit.
  float edgeLine=band(beyond+.13,.075,fw)*(1.-off);
  float line=edgeLine;
  float at=mod(d-GRID+LAP*.5,LAP)-LAP*.5; // metres past the timing line
  float across=1.-smoothstep(hw-.12-fw,hw-.12+fw,lane);
  // The timing line, and the six grid boxes behind it.
  float AA=max(fw,fd);
  if(abs(at)<1.6){
    float sq0=sin((coord.x+.25)*6.2831853/1.)*sin(at*6.2831853/1.);
    float chequer=mix(.5,smoothstep(-.5,.5,sq0/max(.05,AA*3.)),1.-smoothstep(.3,.8,AA));
    float zone=band(at,1.,fd)*across;
    base=mix(base,mix(vec3(.05),vec3(.84),chequer),zone*.92);
  }else if(at<-18.&&at>-66.){
    for(int i=0;i<3;i++){
      float front=at+60.-float(i)*17.5-2.85; // in front of the nose
      float x=abs(lane-3.4);
      line=max(line,band(front,.075,fd)*band(x,1.25,fw));
      line=max(line,band(x-1.2,.06,fw)*band(front+.55,.55,fd));
    }
  }
  line*=smoothstep(-.52,-.2,fine+.41*large);
  base=mix(base,vec3(.83,.82,.78)+grain*.16,line*.9*(1.-off));
  // Kerbs: red and white blocks with a shallow saw tooth.
  float block=smoothstep(-.5,.5,sin(d*3.14159265/1.6)/max(.04,fd*2.));
  float tooth=.5+.5*sin(d*7.854);
  vec3 curb=mix(vec3(.67,.075,.06),vec3(.86,.85,.81),mix(block,.5,smoothstep(1.2,3.5,fd)));
  curb*=.80+.2*mix(tooth,.6,smoothstep(.12,.4,fd))+.12*fine;
  curb*=1.-.28*smoothstep(.35,.0,beyond)*rubber-.1*wear;
  base=mix(base,curb,onKerb);
  base=mix(base,vec3(.16,.34,.20)+grain*.1,strip);

  // Mown turf, lighter and darker by the pass of the mower.
  vec4 turf=texture2D(fields,P.xz*.171),blade=texture2D(chip,P.xz*.83);
  float mow=smoothstep(-.3,.3,sin(coord.x*.785));
  vec3 lawn=mix(vec3(.150,.226,.066),vec3(.243,.318,.106),sat(.5+(turf.g-.5)*.9+(broad.z-.5)*.8));
  lawn=mix(lawn,vec3(.315,.31,.14),smoothstep(.56,.8,broad.b*.55+turf.r*.45)*.55);
  lawn*=.93+.14*mow*(1.-smoothstep(1.,4.,fw));
  lawn*=.80+.44*blade.b;
  lawn*=1.-.22*(1.-smoothstep(.0,.9,beyond-lip));
  base=mix(base,lawn,grass);
  // Rounded stones raked across the direction of travel.
  float rake=.5+.5*sin(d*2.1+shape.x*5.);
  vec3 stones=vec3(.588,.536,.452)*(.76+.55*texture2D(chip,P.xz*.52).b*(1.-smoothstep(20.,90.,dist))+.24*smoothstep(20.,90.,dist))*(.93+.1*rake*(1.-smoothstep(.25,1.2,fd)));
  stones*=.93+.16*broad.g;
  base=mix(base,stones,gravel);
  #ifdef CITY
  // Four lanes with broken lines, and plain concrete up to the wall.
  base=mix(base,vec3(.34,.335,.33)+grain*.14,off);
  // Reflective paint: it stays readable between the lamps and far ahead.
  float dash=mix(smoothstep(.30,.30-fd/9.,abs(fract(d/9.)-.3)),.6,smoothstep(3.,9.,fd));
  float lanes=dash*max(band(lane-3.5,.09,fw),band(coord.x,.09,fw))*(1.-off);
  float paint=max(lanes,band(beyond+.32,.10,fw))*(1.-smoothstep(1.2,4.,fw));
  base=mix(base,vec3(.90,.89,.85)+grain*.10,paint*.95);
  #endif
  base*=1.-mix(.10,.19,hard)*moisture-.16*puddle;

  if(passId>.5){
    vec3 c=base*(bounce*.974+keyLight*.5*shading);
    float lamp=exp(-abs(dot(P.xz-playerPos.xz,playerDir.xz)+2.22)*1.46);
    c+=vec3(1.,.049,.021)*lamp*(lampOutput[0].z+lampOutput[0].w)*.5*(.11+brakePower*.42);
    gl_FragColor=vec4(aerial(c,P),1.);
    return;
  }
  float ao;
  vec3 artificial=localLight(P,playerPos,playerDir,brakePower,lampsOn,grain,lampOutput[0],ao);
  if(crashLight.w>0.){
    vec3 q=crashLight.xyz-P;
    artificial+=vec3(1.,.317,.059)*crashLight.w*.63/(.31+dot(q,q));
  }
  for(int i=0;i<6;i++){
    vec4 car=cars[i];
    vec3 dp=car.xyz-P;
    if(dot(dp,dp)<1089.){
      float a;
      artificial+=localLight(P,car.xyz,axes[i],car.w,lampsOn,grain,lampOutput[i+1],a);
      ao*=a;
    }
  }
  #ifdef CITY
  // Pools of warm light under the lamps on alternate sides.
  float cell=floor(d/19.);
  for(int i=-1;i<=1;i++){
    float n=cell+float(i),s=mod(n,2.)*2.-1.;
    vec2 q=vec2(d-(n+.5)*19.,(coord.x-s*5.2)*1.05);
    float f=1.+dot(q,q)*.026;
    artificial+=vec3(1.,.73,.44)*1.05/(f*f);
  }
  #endif
  vec2 bump=((rock.rg-.5)*.87+(grit.rg-.5)*.36)*mix(.5,1.,hard)+(top.br-.5)*.21;
  bump.y+=onKerb*cos(d*7.854)*.7*(1.-smoothstep(.12,.4,fd));
  vec3 nr=normalize(norm+vec3(bump.x,0.,bump.y)*(.273-.208*puddle));
  float nH=sat(dot(nr,normalize(v+sun)));
  float fres=pow(1.-sat(dot(norm,v)),3.16);
  vec3 c=base*(amb+sunColor*shadow+artificial*.84);
  float shine=smoothstep(0.,.135,damp)*hard;
  if(shine>.01&&dist<201.){
    vec4 clip=mirrorVP*vec4(P,1.);
    vec2 r=clip.xy/clip.w*.5+.5;
    vec2 texels=r*vec2(textureSize(mirrorMap,0));
    vec2 du=dFdx(texels),dv=dFdy(texels);
    float lod=min(3.,.5*log2(max(1.,max(dot(du,du),dot(dv,dv)))))+.29+rough*2.33;
    float distortion=mix(.061,.007,puddle)*(.4+.6*(1.-smoothstep(6.,150.,dist)));
    r+=(bump*distortion+((top.rb-.5)*.0035+(grit.rg-.5)*.0011)*puddle)*vec2(.694,1.278);
    vec3 env=textureLod(mirrorMap,clamp(r,.002,.998),lod).rgb;
    float valid=smoothstep(0.,.04,min(min(r.x,r.y),min(1.-r.x,1.-r.y)));
    float reflectivity=(.033+fres*.316)*moisture+(.31+.36*fres)*puddle+.036*fres;
    c=mix(c,env,reflectivity*(1.-line*.34)*shine*valid*(1.-smoothstep(75.,201.,dist)));
  }
  float spec=.107*pow(nH,53.)+moisture*.287*pow(nH,284.)+puddle*1.91*pow(nH,1441.);
  c+=keyLight*spec*shading*hard;
  c+=artificial*(.21+moisture*.31+fine*.14)*hard;
  c*=ao;
  #ifdef CITY
  c=max(c,vec3(.56,.55,.51)*paint*mix(1.,ao,.6));
  #endif
  gl_FragColor=vec4(aerial(c,P),1.);
}`

// ---- the land outside the barriers
const landVertex=/*glsl*/`
varying vec3 P,N;
void main(){
  P=position;N=normal;
  ${project}
}`
const landFragment=city+/*glsl*/`
varying vec3 P,N;
uniform float damp;
void main(){
  vec3 n=normalize(N);
  float dist=length(cameraPosition-P);
  vec4 broad=texture2D(fields,P.xz*.0061),mid=texture2D(fields,P.xz*.043),near=texture2D(fields,P.xz*.171);
  float detail=1.-smoothstep(60.,260.,dist);
  vec3 c=mix(vec3(.128,.196,.062),vec3(.236,.296,.108),sat(.5+(mid.g-.5)*.8+(broad.z-.5)*.9+(near.r-.5)*.6*detail));
  c=mix(c,vec3(.35,.27,.17),smoothstep(.60,.78,broad.r*.6+mid.b*.4)*.6);
  // Oil palm estates close over the ground a few hundred metres out.
  vec2 far=max(abs(P.xz-vec2(-123.,-10.))-vec2(720.,600.),0.);
  float estate=smoothstep(0.,260.,length(far));
  vec4 crown=texture2D(fields,P.xz*.011);
  c=mix(c,vec3(.075,.125,.052)*(.7+.8*crown.g),estate*.85);
  c*=1.-.13*damp;
  #ifdef CITY
  c=vec3(.15,.15,.16)*(.8+.4*mid.g);
  #endif
  c*=ambientLight(n,P)+keyLight*(.3+.42*sat(dot(n,sun)))*(passId>.5?1.:surfaceLight(P,n));
  gl_FragColor=vec4(aerial(c,P),1.);
}`

// ---- barriers, stands, buildings. kind picks a pattern, see kinds below.
export const kinds={plain:0,rail:1,tyre:2,crowd:3,fence:4,sign:5,glass:6,cloth:7,lamp:8,tarmac:9,tower:10,neon:11}
const solidVertex=/*glsl*/`
invariant gl_Position;
attribute vec3 tone;
attribute vec2 place;
attribute float kind;
varying vec3 P,N,vTone;
varying vec2 coord;
varying float vKind;
void main(){
  P=position;N=normal;vTone=tone;coord=place;vKind=kind;
  ${project}
}`
const solidFragment=city+/*glsl*/`
varying vec3 P,N,vTone;
varying vec2 coord;
varying float vKind;
uniform sampler2D board,chip;
uniform float damp,raceLights;
void main(){
  int k=int(vKind+.5);
  vec3 n=normalize(N);
  vec3 v=normalize(cameraPosition-P);
  bool back=dot(n,v)<0.;
  if(back)n=-n;
  float dist=length(cameraPosition-P);
  vec3 c=vTone;
  float gloss=0.,through=0.,glow=0.;
  vec3 windows=vec3(0.);
  if(k==4){
    // Catch fence. Up close the mesh, further away just a haze.
    vec2 q=abs(fract(vec2(coord.x+coord.y,coord.x-coord.y)*8.)-.5);
    vec2 w=fwidth(coord)*8.;
    float px=max(w.x,w.y);
    float wire=1.-smoothstep(.07,.07+px,min(q.x,q.y));
    float cover=mix(wire,.2,smoothstep(.25,.7,px));
    float post=1.-smoothstep(.035,.05+fwidth(coord.x),abs(fract(coord.x/4.+.5)-.5)*4.);
    cover=max(cover,post);
    float noise=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    if(cover<noise*.98+.01)discard;
    c=mix(vec3(.40,.42,.43),vec3(.52),post);
  }else if(k==5){
    vec4 t=texture2D(board,coord);
    c=t.rgb;
    // Boards are blank behind. A flag shows through.
    if(back&&!(coord.x<.38&&coord.y>.58&&coord.y<.78))c=vec3(.46,.47,.48);
  }else if(k==1){
    // Three-beam steel rail on posts.
    float h=coord.y/.31;
    float bend=sin(h*6.2831853);
    float fade=1.-smoothstep(.12,.4,fwidth(h));
    n=normalize(n+vec3(0.,bend*.75*fade,0.));
    c*=.90+.10*cos(h*6.2831853)*fade;
    c*=.93+.14*texture2D(fields,coord*vec2(.07,.4)).g;
    float joint=1.-smoothstep(.02,.03+fwidth(coord.x),abs(fract(coord.x/4.)-.5)*4.);
    c*=1.-.35*joint;
    gloss=.35;
  }else if(k==2){
    // Bundled tyres behind a conveyor belt band.
    float a=coord.x*6.2831853/.62;
    float fade=1.-smoothstep(.12,.45,fwidth(coord.x)/.62*2.);
    float row=abs(fract(coord.y/.24)-.5)*2.;
    c*=mix(.72,mix(.38,1.06,pow(.5+.5*cos(a),.6))*(.74+.3*(1.-row*row)),fade);
    c*=.9+.2*texture2D(fields,coord*.13).r;
  }else if(k==3){
    // Spectators: a head and shoulders in roughly two seats out of three.
    vec2 cell=vec2(coord.x/.56,coord.y);
    vec2 id=floor(cell),q=fract(cell)-vec2(.5,.0);
    float h=hash21(id),g=hash21(id+37.7);
    float far=smoothstep(.35,1.1,fwidth(cell.x));
    float there=step(h,.84);
    vec3 shirt=mix(vec3(.82,.80,.76),vec3(.16,.20,.36),step(.35,g));
    shirt=mix(shirt,vec3(.70,.12,.10),step(.55,g));
    shirt=mix(shirt,vec3(.86,.66,.16),step(.72,g));
    shirt=mix(shirt,vec3(.13,.13,.14),step(.82,g));
    float body=there*(1.-smoothstep(.33,.39,abs(q.x)))*step(q.y,.79);
    float head=there*step(length((q-vec2(0.,.865))/vec2(.21,.105)),1.);
    vec3 near=mix(mix(vTone,shirt,body),mix(vec3(.30,.19,.13),vec3(.08),step(.93,q.y+.12*g)),head);
    c=mix(near,mix(vTone,mix(shirt,vec3(.38,.34,.33),.45),.55*there+.1),far);
    c*=.72+.34*fract(coord.y);
  }else if(k==6){
    gloss=.9;
    float mull=1.-smoothstep(.03,.05+fwidth(coord.x),abs(fract(coord.x/2.4)-.5)*2.4);
    c=mix(c,vec3(.55),mull);
  }else if(k==7){
    through=.55;
    c*=.95+.05*texture2D(fields,P.xz*.2).g;
  }else if(k==8){
    glow=coord.x<0.?1.:step(coord.x+.5,raceLights);
    c=mix(vTone*.13,vTone,glow);
  }else if(k==9){
    float g=texture2D(chip,P.xz*.33).b;
    c*=.86+.28*g;
    c*=1.-.16*damp;
  }else if(k==10){
    // Offices and flats: some windows lit, some blinds down, floor by floor.
    vec2 q=coord/vec2(1.9,3.1),id=floor(q),f=fract(q);
    float tint=floor(vTone.r*300.+.5)+floor(vTone.b*170.+.5)*3.;
    float h=hash21(id+tint),g=hash21(id*1.7+11.3+tint),row=hash21(vec2(id.y,tint));
    float lit=step(h,.30+.34*step(.62,row));
    vec2 w=max(fwidth(q),vec2(.001));
    vec2 e=smoothstep(vec2(.14)-w,vec2(.14)+w,f)*(1.-smoothstep(vec2(.86,.74)-w,vec2(.86,.74)+w,f));
    float far=smoothstep(.35,1.4,max(w.x,w.y));
    vec3 room=mix(vec3(1.,.77,.44),vec3(.70,.86,1.),step(.66,g))*(.45+.65*fract(h*17.));
    windows=mix(room*lit*e.x*e.y,vec3(.86,.75,.55)*.17,far);
    windows*=step(1.2,coord.y);
    gloss=.25;
  }else if(k==11){
    vec4 t=texture2D(board,coord);
    c=t.rgb;windows=back?vec3(0.):t.rgb*1.05;
    if(back)c=vec3(.12);
  }else c*=.95+.1*texture2D(fields,(P.xz+P.y)*.09).g;
  float light=passId>.5?1.:surfaceLight(P,n);
  float face=dot(n,sun);
  vec3 col=c*(ambientLight(n,P)*(.92+.08*n.y)+keyLight*light*(.17+.70*sat(face)+through*sat(-face)));
  if(gloss>0.){
    vec3 r=reflect(-v,n);
    float f=pow(1.-sat(dot(n,v)),3.);
    vec3 sky=mix(mist*.9,bounce*1.5,sat(r.y*1.8));
    col=mix(col,sky,gloss*(.22+.6*f));
    col+=keyLight*light*gloss*pow(sat(dot(r,sun)),60.)*.6;
  }
  col=mix(col,vTone*1.25,glow*.85*float(k==8));
  #ifdef CITY
  if(k!=8&&k!=11)col+=c*vec3(.50,.38,.27)*(.25+.75*exp(-max(0.,P.y-16.)*.06));
  #endif
  col+=windows;
  gl_FragColor=vec4(aerial(col,P),1.);
}`

// ---- trees: two crossed cards each, from the same atlas as the road's
const treeVertex=/*glsl*/`
attribute vec4 root,look; // x y z height; atlas column, row, yaw, tone
varying vec3 P,N;
varying vec2 coord;
varying vec3 vMode; // height fraction, across, tone
void main(){
  float c=cos(look.z),s=sin(look.z);
  vec3 q=position*root.w;
  P=root.xyz+vec3(q.x*c+q.z*s,q.y,q.z*c-q.x*s);
  N=vec3(normal.x*c+normal.z*s,0.,normal.z*c-normal.x*s);
  coord=vec2((look.x+uv.x)*.25,1.-(look.y+1.-uv.y)*.2);
  vMode=vec3(uv.y,uv.x,look.w);
  ${project}
}`
const treeFragment=/*glsl*/`
varying vec3 P,N;
varying vec2 coord;
varying vec3 vMode;
uniform sampler2D treeline;
void main(){
  vec4 leaf=texture2D(treeline,coord,-.65);
  if(leaf.a<.40)discard;
  float up=smoothstep(.15,.93,vMode.x);
  vec3 V=normalize(cameraPosition-P);
  float over=sunShaft(-V);
  vec2 bulb=(vMode.yx-vec2(.5,.62))*vec2(2.1,2.7);
  vec3 face=vec3(N.z*bulb.x,bulb.y,-N.x*bulb.x)+N*sign(dot(N,V))*sqrt(max(0.,1.-dot(bulb,bulb)));
  float light=dot(face,sun);
  float open=smoothstep(.25,.77,texture2D(fields,(P.xz+P.y*vec2(.37,.54))*.029,1.5).g*.8+.24*light);
  float sh=(.26+.6*open)*(.14+.82*up);
  vec3 col=leaf.rgb*vMode.z*(bounce*(.56+.38*up)+keyLight*(.26+.2*up+.38*sat(light)+over*.3)*sh*1.12);
  gl_FragColor=vec4(aerial(col,P),1.);
}`
export function circuitMaterials(u,board){
  const uniforms=u
  u.board={value:board}
  u.raceLights={value:0}
  const make=(vertexShader,fragmentShader,name)=>{
    const m=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader:common+fragmentShader,side:T.DoubleSide})
    m.name=name
    return m
  }
  const treeDepth=new T.ShaderMaterial({uniforms:u,vertexShader:treeVertex,side:T.DoubleSide,colorWrite:false,fragmentShader:/*glsl*/`
    varying vec2 coord;uniform sampler2D treeline;
    void main(){if(texture2D(treeline,coord).a<.4)discard;gl_FragColor=vec4(0.);}`})
  return {track:make(trackVertex,trackFragment,'Track'),land:make(landVertex,landFragment,'Land'),
    solid:make(solidVertex,solidFragment,'Trackside'),tree:make(treeVertex,treeFragment,'Trees'),treeDepth}
}
