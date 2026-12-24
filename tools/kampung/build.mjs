// Built for Jalan Jauh. Inputs are the original Strada files, from the first commit of this repository:
// git show 1aa92a8:public/models/villages.bin and git show 1aa92a8:public/surface/villages.webp (signs.py)
// Replace the Italian street kit in villages.bin with Malaysian buildings.
// node tools/kampung/build.mjs <original villages.bin> <output> <ao binary>
// Local axes: x along the street (viewer's right), y into the plot, z up.
import {readFileSync,writeFileSync} from 'node:fs'
import {inflateSync,deflateSync} from 'node:zlib'
import {execFileSync} from 'node:child_process'
const [input,output,aoTool]=process.argv.slice(2)
const PI=Math.PI,{sin,cos,min,max,abs,hypot,round,ceil}=Math
const T={LIME:0,STONE:1,PLASTER:2,PAVE:3,TILE:4,SLATE:5,WOOD:6,IRON:7,LOUVRE:8,GLASS:9,CURTAIN:10,SHOP:11,DOOR:12,ZINC:13,CLOTH:14,LATTICE:15,
  GREY:18,BRICK:19,SAND:20,COPPER:21,DARK:22,WELCOME:40,MENU:41,YEAR:42,SHUTTER:43,KOPI:44,BYE:45,GRASS:46,GOLD:47,LEAF:52,SURAU:55,NAME:56,FLAG:57,BOARDS:58,CONCRETE:61,STEEL:62,LAMP:63}
const W=[1,1,1]
const rgb=(r,g,b)=>[r,g,b],mul=(a,k)=>a.map(v=>v*k)
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]]
const norm=a=>{const l=hypot(...a)||1;return a.map(v=>v/l)}
const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t)

class Mesh{
  constructor(near){this.near=near;this.v=[];this.i=[]}
  // Counter-clockwise seen from outside. uv in tile repeats.
  poly(pts,tile,tint=W,uvs,n,lit=0){
    const N=n??norm(cross(sub(pts[1],pts[0]),sub(pts[2],pts[0]))),s=this.v.length
    pts.forEach((p,k)=>this.v.push({p,n:Array.isArray(N[0])?N[k]:N,uv:uvs[k],tile,tint,lit}))
    for(let k=1;k<pts.length-1;k++)this.i.push(s,s+k,s+k+1)
  }
  quad(a,b,c,d,tile,tint=W,{u=1,v=1,scale,lit=0,cell=1.5,flat}={}){
    const w=hypot(...sub(b,a)),h=hypot(...sub(d,a))
    if(scale){u=w/scale;v=h/scale}
    // Split large faces so baked shade has somewhere to live.
    const nx=this.near&&!flat?max(1,round(w/cell)):1,ny=this.near&&!flat?max(1,round(h/cell)):1
    const at=(s,t)=>lerp(lerp(a,b,s),lerp(d,c,s),t)
    for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
      const s0=i/nx,s1=(i+1)/nx,t0=j/ny,t1=(j+1)/ny
      this.poly([at(s0,t0),at(s1,t0),at(s1,t1),at(s0,t1)],tile,tint,[[s0*u,t0*v],[s1*u,t0*v],[s1*u,t1*v],[s0*u,t1*v]],undefined,lit)
    }
  }
  // sides: which faces to draw, from "flrbtd" (front, left, right, back, top, down)
  box(x0,y0,z0,x1,y1,z1,tile,tint=W,scale=2.1,sides='flrbtd',o={}){
    const q=(...p)=>this.quad(...p,tile,tint,{scale,...o})
    if(sides.includes('f'))q([x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1])
    if(sides.includes('b'))q([x1,y1,z0],[x0,y1,z0],[x0,y1,z1],[x1,y1,z1])
    if(sides.includes('l'))q([x0,y1,z0],[x0,y0,z0],[x0,y0,z1],[x0,y1,z1])
    if(sides.includes('r'))q([x1,y0,z0],[x1,y1,z0],[x1,y1,z1],[x1,y0,z1])
    if(sides.includes('t'))q([x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1])
    if(sides.includes('d'))q([x0,y1,z0],[x1,y1,z0],[x1,y0,z0],[x0,y0,z0])
  }
  // Picture on the street face
  sign(x0,z0,x1,z1,y,tile,tint=W,lit=0){this.quad([x0,y,z0],[x1,y,z0],[x1,y,z1],[x0,y,z1],tile,tint,{flat:true,lit})}
  // Surface of revolution, profile [[r,z],...] from the bottom upwards
  lathe(x,y,profile,n,tile,tint=W,scale=2){
    let run=0
    for(let k=0;k<profile.length-1;k++){
      const [r0,z0]=profile[k],[r1,z1]=profile[k+1],len=hypot(r1-r0,z1-z0)
      const slope=(a,b)=>{const p=profile[max(0,a)],q=profile[min(profile.length-1,b)];return norm([q[1]-p[1],0,p[0]-q[0]])}
      const n0=slope(k-1,k+1),n1=slope(k,k+2)
      for(let i=0;i<n;i++){
        const a=2*PI*i/n,b=2*PI*(i+1)/n,P=(r,t,z)=>[x+r*cos(t),y+r*sin(t),z],N=(m,t)=>[m[0]*cos(t),m[0]*sin(t),m[2]]
        const w=2*PI*max(r0,r1)/scale,u0=w*i/n,u1=w*(i+1)/n,v0=run/scale,v1=(run+len)/scale
        this.poly([P(r0,a,z0),P(r0,b,z0),P(r1,b,z1),P(r1,a,z1)],tile,tint,[[u0,v0],[u1,v0],[u1,v1],[u0,v1]],[N(n0,a),N(n0,b),N(n1,b),N(n1,a)])
      }
      run+=len
    }
  }
  tube(a,b,r0,r1,n,tile,tint=W,scale=1){
    const d=norm(sub(b,a)),e=norm(cross(d,abs(d[2])<.9?[0,0,1]:[1,0,0])),f=cross(d,e),L=hypot(...sub(b,a))
    for(let i=0;i<n;i++){
      const s=2*PI*i/n,t=2*PI*(i+1)/n,N=q=>add(mul(e,cos(q)),mul(f,sin(q)))
      this.poly([add(a,mul(N(s),r0)),add(a,mul(N(t),r0)),add(b,mul(N(t),r1)),add(b,mul(N(s),r1))],tile,tint,
        [[i/n,0],[(i+1)/n,0],[(i+1)/n,L/scale],[i/n,L/scale]],[N(s),N(t),N(t),N(s)])
    }
  }
}

// ------------------------------------------------------------ shophouses
const PAINT={sky:rgb(.62,.83,.93),mint:rgb(.66,.9,.76),butter:rgb(1.08,.95,.62),coral:rgb(1.05,.62,.5),cream:rgb(1.08,1.02,.88),rose:rgb(1.05,.74,.74),
  lilac:rgb(.8,.76,.94),white:rgb(1.08,1.08,1.05),teal:rgb(.42,.72,.72),peach:rgb(1.1,.82,.62),olive:rgb(.78,.82,.56)}
const TRIM=rgb(1.1,1.09,1.03)
function shophouse(g,W0,units,{three=false,red=1}={}){
  const {near}=g,w=W0/units.length,xL=-W0/2,D=8.1,way=2.35
  const z1=3.62,z2=7.15,top=three?10.5:z2
  const tilesFloor=rgb(.98,.5,.36)
  g.box(xL,0,-7.4,-xL,D,.1,T.STONE,rgb(.95,.93,.9),2.4,near?'flrb':'flr',{cell:4})
  g.quad([xL,0,.1],[-xL,0,.1],[-xL,way,.1],[xL,way,.1],T.PAVE,tilesFloor,{scale:1.3})
  units.forEach((u,k)=>{
    const x0=xL+k*w,x1=x0+w,c=(x0+x1)/2,col=PAINT[u.paint],pil=.42
    // Five-foot way: shop front, ceiling and the columns carrying the upper floor
    g.quad([x0,way,.1],[x1,way,.1],[x1,way,3.25],[x0,way,3.25],T.LIME,mul(col,.93),{scale:2.4})
    g.quad([x0,way,3.25],[x1,way,3.25],[x1,0,3.25],[x0,0,3.25],T.PLASTER,mul(TRIM,.85),{scale:2.6})
    const f=way-.03,shop=u.shop??'glass'
    if(shop==='shutter'){
      g.quad([x0+.5,f,.12],[x1-.5,f,.12],[x1-.5,f,2.75],[x0+.5,f,2.75],T.ZINC,u.roller??rgb(.55,.72,.86),{u:1,v:2,flat:!near})
    }else if(shop==='open'){
      g.sign(x0+.45,.12,x1-.45,2.85,f,T.DARK,rgb(.42,.36,.3))
      g.sign(x0+.55,.55,x1-.55,2.7,f-.02,T.SHOP,rgb(1.05,1,.92))
      if(near){
        for(let i=0;i<4;i++){const a=x0+.62+i*(w-1.24)/4,b=a+(w-1.24)/4-.08;g.box(a,f-.62,.12,b,f-.06,.62+.16*(i%2),T.WOOD,rgb(.75,.6,.45),1.2,'flrt');g.quad([a,f-.62,.64+.16*(i%2)],[b,f-.62,.64+.16*(i%2)],[b,f-.06,.78+.16*(i%2)],[a,f-.06,.78+.16*(i%2)],[48,49,50,49][i],W,{scale:.7,flat:true})}
      }
    }else{
      const door=.95,s=k%2?1:-1,dx=s>0?x1-.5-door:x0+.5
      g.sign(dx,.12,dx+door,2.55,f,T.DOOR,u.door??rgb(.9,.75,.6))
      const a=s>0?x0+.5:x0+.5+door+.22,b=s>0?dx-.22:x1-.5
      g.sign(a,.75,b,2.65,f,T.SHOP)
      if(near)g.box(a-.06,f-.09,.62,b+.06,f,.75,T.WOOD,rgb(.7,.5,.36),1.4,'flrt')
    }
    // Upper floors
    const floors=three?[[z1,z2],[z2,top]]:[[z1,top]]
    for(const [za,zb] of floors){
      g.quad([x0,0,za],[x1,0,za],[x1,0,zb],[x0,0,zb],T.LIME,col,{scale:3.1})
      const n=w>5.1?3:2,ww=min(1.08,(w-1)/n-.24),pitch=(w-.75)/n,zs=za===z1?za+1.12:za+.75,ze=zs+1.75
      for(let i=0;i<n;i++){
        const m=x0+.375+pitch*(i+.5),a=m-ww/2,b=m+ww/2,closed=(i*7+k*3+n+(za===z1?0:1))%3===0
        const sh=u.shutter??rgb(.42,.66,.6)
        if(closed)g.sign(a,zs,b,ze,-.045,T.SHUTTER,sh)
        else{
          g.sign(a,zs,b,ze,-.03,(i+k)%2?T.CURTAIN:T.GLASS,W,(i+k)%2)
          // Louvred leaves folded back against the wall
          if(near)for(const s of [-1,1]){
            const h=s<0?a:b,e=h+s*ww*.42
            g.quad(s<0?[e,-.2,zs]:[h,-.05,zs],s<0?[h,-.05,zs]:[e,-.2,zs],s<0?[h,-.05,ze]:[e,-.2,ze],s<0?[e,-.2,ze]:[h,-.05,ze],T.LOUVRE,sh,{flat:true})
          }
        }
        if(near){
          g.box(a-.1,-.13,zs-.13,b+.1,0,zs,T.PLASTER,TRIM,2,'flrt')
          g.box(a-.1,-.1,ze,b+.1,0,ze+.11,T.PLASTER,TRIM,2,'flrd')
          // Fan-shaped hood over every opening
          const N=6,r=ww/2+.05,h=.3
          for(let q=0;q<N;q++){const t0=PI*q/N,t1=PI*(q+1)/N;g.poly([[m,-.06,ze+.11],[m+r*cos(t0),-.06,ze+.11+h*sin(t0)],[m+r*cos(t1),-.06,ze+.11+h*sin(t1)]],T.PLASTER,q%2?TRIM:mul(sh,1.1),[[.5,0],[.6,.4],[.4,.4]])}
        }
      }
      if(near)g.box(x0+.32,-.05,za+.12,x1-.32,0,za+.55,T.PLASTER,mul(TRIM,.97),2.4,'flrt')
    }
    // Shop board over the arcade
    const sw=min(w*.84,4.3),sz=sw/4.6
    g.box(c-sw/2-.06,-.2,z1+.04,c+sw/2+.06,-.02,z1+.12+sz,T.IRON,rgb(.4,.4,.42),1.5,near?'flrtd':'f')
    g.sign(c-sw/2,z1+.08,c+sw/2,z1+.08+sz,-.215,u.sign)
    // Beam with a shallow arch
    const n=near?8:2,aw=w-pil
    for(let i=0;i<n;i++){
      const a=x0+pil/2+aw*i/n,b=x0+pil/2+aw*(i+1)/n,z=q=>2.62+.52*sin(PI*q/n)**.6
      g.quad([a,0,z(i)],[b,0,z(i+1)],[b,0,z1],[a,0,z1],T.LIME,mul(col,1.03),{scale:3.1,flat:true})
      if(near)g.quad([a,.34,z(i)],[b,.34,z(i+1)],[b,0,z(i+1)],[a,0,z(i)],T.PLASTER,TRIM,{scale:2,flat:true})
    }
    // Parapet with the unit's own gable
    const p0=top,p=near?1:.8
    g.box(x0,-.16,p0-.02,x1,.02,p0+.2,T.PLASTER,TRIM,2.4,near?'flrtd':'ft')
    const shape=(u.gable??0)%3
    g.box(x0+.02,-.02,p0+.2,x1-.02,.28,p0+.72,T.LIME,col,3,near?'ftb':'f')
    if(near)g.box(x0,-.08,p0+.72,x1,.34,p0+.84,T.PLASTER,TRIM,2.4,'fbtd')
    if(shape!==2){
      const N=near?10:4,r=w*.27,H=shape?1.15:.95,pts=[]
      for(let q=0;q<=N;q++){const t=PI*q/N;pts.push(shape?[c+r*cos(t),H*sin(t)**.8]:[c+r*(1-2*q/N),H*(1-abs(1-2*q/N))+.12])}
      const zb=p0+.8
      for(let q=0;q<N;q++){
        const [xa,ha]=pts[q],[xb,hb]=pts[q+1]
        g.quad([xb,-.02,zb],[xa,-.02,zb],[xa,-.02,zb+ha],[xb,-.02,zb+hb],T.LIME,col,{scale:3,flat:true})
        if(near){g.quad([xa,.26,zb],[xb,.26,zb],[xb,.26,zb+hb],[xa,.26,zb+ha],T.LIME,col,{scale:3,flat:true});g.quad([xb,-.1,zb+hb],[xa,-.1,zb+ha],[xa,.32,zb+ha],[xb,.32,zb+hb],T.PLASTER,TRIM,{scale:2,flat:true});g.quad([xb,-.08,zb+hb-.1],[xa,-.08,zb+ha-.1],[xa,-.1,zb+ha],[xb,-.1,zb+hb],T.PLASTER,TRIM,{scale:2,flat:true})}
      }
      g.sign(c-.4,zb+.1,c+.4,zb+.56,-.04,T.YEAR,mul(col,1.02))
    }else if(near)for(let q=0;q<4;q++){const a=x0+.35+q*(w-.7)/3;g.lathe(a,.13,[[.13,p0+.84],[.09,p0+.95],[.19,p0+1.12],[.12,p0+1.28],[0,p0+1.36]],6,T.PLASTER,TRIM)}
    if(near){
      // Awning, wall lamp, cooling unit and the hanging side sign
      if(u.awning){const a=x0+.4,b=x1-.4;const S=6;for(let q=0;q<S;q++){const m=a+(b-a)*q/S,o=a+(b-a)*(q+1)/S,t=q%2?rgb(1.05,1.04,.98):u.awning;g.quad([m,-1.05,2.42],[o,-1.05,2.42],[o,-.02,3.02],[m,-.02,3.02],T.CLOTH,t,{flat:true});g.quad([m,-1.05,2.24],[o,-1.05,2.24],[o,-1.05,2.42],[m,-1.05,2.42],T.CLOTH,t,{flat:true});g.quad([m,-.02,3],[o,-.02,3],[o,-1.05,2.4],[m,-1.05,2.4],T.CLOTH,mul(t,.6),{flat:true})}}
      if(u.hang){const a=x1-.12;g.box(a-.05,-1.02,4.35,a+.05,-.12,5.25,T.IRON,rgb(.3,.3,.3),1,'fbtd');g.quad([a-.06,-.12,4.35],[a-.06,-1.02,4.35],[a-.06,-1.02,5.25],[a-.06,-.12,5.25],u.hang,W,{flat:true});g.quad([a+.06,-1.02,4.35],[a+.06,-.12,4.35],[a+.06,-.12,5.25],[a+.06,-1.02,5.25],u.hang,W,{flat:true})}
      g.box(c-.09,way-1.1,3.02,c+.09,way-.92,3.24,T.LAMP,rgb(1.1,1,.8),1,'flrbd')
    }
  })
  // Columns and party-wall pilasters
  for(let k=0;k<=units.length;k++){
    const x=xL+k*w,a=k===0?x:x-.21,b=k===units.length?x:x+.21,c0=k===0?a:a,c1=k===0?a+.42:k===units.length?b:b,a1=k===units.length?b-.42:c0
    g.box(a1,.0,.1,c1,.42,3.3,T.PLASTER,TRIM,2.2,near?'flrb':'flr')
    g.box(a1,-.09,3.62,c1,0,top+.0,T.PLASTER,TRIM,2.2,near?'flr':'f')
    if(near){g.box(a1-.05,-.05,.1,c1+.05,.47,.5,T.CONCRETE,rgb(.75,.72,.68),2,'flrbt');g.box(a1-.05,-.06,2.42,c1+.05,.47,2.62,T.PLASTER,TRIM,2,'flrbtd')}
  }
  // End walls, back and a pitched tile roof behind the parapet
  const wall=mul(PAINT[units[0].paint],.96),wall2=mul(PAINT[units.at(-1).paint],.96),y0=.28,yr=4.1,zr=top+2.15,ze=top+.15
  for(const [x,s,c] of [[xL,-1,wall],[-xL,1,wall2]]){
    const q=(ya,za,yb,zb)=>s<0?g.quad([x,yb,za],[x,ya,za],[x,ya,zb],[x,yb,zb],T.LIME,c,{scale:3,cell:2.2}):g.quad([x,ya,za],[x,yb,za],[x,yb,zb],[x,ya,zb],T.LIME,c,{scale:3,cell:2.2})
    q(way,.1,D,3.3);q(0,3.3,D,ze)
    const t=[[x,y0,ze],[x,D,ze],[x,yr,zr]];g.poly(s<0?[t[1],t[0],t[2]]:t,T.LIME,c,[[0,0],[2.5,0],[1.2,.7]])
  }
  g.quad([-xL,D,.1],[xL,D,.1],[xL,D,ze],[-xL,D,ze],T.LIME,mul(wall,.9),{scale:3,cell:3})
  const tile=rgb(red,red*.98,red*.95)
  g.quad([xL,y0,ze],[-xL,y0,ze],[-xL,yr,zr],[xL,yr,zr],T.TILE,tile,{scale:1.5,cell:3})
  g.quad([-xL+.0,D+.45,ze-.25],[xL,D+.45,ze-.25],[xL,yr,zr],[-xL,yr,zr],T.TILE,tile,{scale:1.5,cell:3})
  if(near){
    g.box(xL-.04,yr-.14,zr-.05,-xL+.04,yr+.14,zr+.13,T.TILE,mul(tile,.8),1,'flrbt')
    for(let k=1;k<units.length;k++){const x=xL+k*w;g.box(x-.12,y0,ze,x+.12,yr,ze+.1,T.PLASTER,TRIM,2,'');for(const [ya,za,yb,zb] of [[y0,ze,yr,zr]]){g.quad([x-.12,ya,za+.25],[x+.12,ya,za+.25],[x+.12,yb,zb+.25],[x-.12,yb,zb+.25],T.PLASTER,TRIM,{scale:2,flat:true});g.quad([x+.12,ya,za],[x+.12,yb,zb],[x+.12,yb,zb+.25],[x+.12,ya,za+.25],T.PLASTER,TRIM,{scale:2,flat:true});g.quad([x-.12,yb,zb],[x-.12,ya,za],[x-.12,ya,za+.25],[x-.12,yb,zb+.25],T.PLASTER,TRIM,{scale:2,flat:true})}}
  }
}

// ------------------------------------------------------------ stilt houses
function rumah(g,W0,{timber=rgb(.72,.5,.34),roof=rgb(.62,.33,.26),trim=rgb(1.1,1.05,.92),shutter=rgb(.4,.68,.62),side=1,sign,floor=1.55,zinc=true}={}){
  const {near}=g,hw=W0/2,y0=2.25,y1=7.3,zf=floor,ze=zf+2.65,s=side,rt=zinc?T.ZINC:T.TILE,rs=zinc?1.6:1.5
  // Yard on a retaining plinth
  g.box(-hw,0,-7.4,hw,8.3,.06,T.STONE,rgb(.92,.9,.86),2.5,'flrb',{cell:5})
  g.quad([-hw,0,.06],[hw,0,.06],[hw,8.3,.06],[-hw,8.3,.06],T.GRASS,rgb(.92,1,.72),{scale:2.2})
  // House body
  const xa=-hw+.75,xb=hw-.75
  const posts=(x0,x1,ya,yb,nx,ny,h)=>{for(let i=0;i<=nx;i++)for(let j=0;j<=ny;j++){const x=x0+(x1-x0)*i/nx,y=ya+(yb-ya)*j/ny
    if(near)g.box(x-.2,y-.2,.02,x+.2,y+.2,.34,T.CONCRETE,rgb(.95,.94,.9),1,'flrbt')
    g.box(x-.1,y-.1,.06,x+.1,y+.1,h,T.WOOD,mul(timber,.62),1.5,near?'flrb':'flr',{flat:true})}}
  posts(xa+.15,xb-.15,y0+.15,y1-.15,near?4:3,near?2:1,zf)
  g.box(xa-.08,y0-.08,zf-.24,xb+.08,y1+.08,zf,T.WOOD,mul(timber,.7),1.6,near?'flrbd':'flrd')
  g.box(xa,y0,zf,xb,y1,ze,T.BOARDS,mul(timber,1.18),1.7,'flrb')
  const win=(m,y,z,w=.86,h=1.42,lit=0,open=false)=>{
    if(open)g.sign(m-w/2,z,m+w/2,z+h,y-.03,T.CURTAIN,W,lit);else g.sign(m-w/2,z,m+w/2,z+h,y-.05,T.SHUTTER,shutter)
    if(near){
      g.box(m-w/2-.1,y-.1,z-.1,m+w/2+.1,y,z,T.WOOD,trim,1,'flrt');g.box(m-w/2-.1,y-.1,z+h,m+w/2+.1,y,z+h+.1,T.WOOD,trim,1,'flrd')
      for(const e of [-1,1])g.box(m+e*(w/2+.05)-.05,y-.08,z,m+e*(w/2+.05)+.05,y,z+h,T.WOOD,trim,1,'flr')
      g.sign(m-w/2,z+h+.1,m+w/2,z+h+.42,y-.03,T.LATTICE,rgb(1,.92,.75))
      if(open)for(const e of [-1,1]){const h0=m+e*w/2,e1=h0+e*w*.46;g.quad(e<0?[e1,y-.26,z]:[h0,y-.05,z],e<0?[h0,y-.05,z]:[e1,y-.26,z],e<0?[h0,y-.05,z+h]:[e1,y-.26,z+h],e<0?[e1,y-.26,z+h]:[h0,y-.05,z+h],T.LOUVRE,shutter,{flat:true})}
    }
  }
  // Porch in front of one half, windows along the other
  const pw=min(4.6,(xb-xa)*.46),pc=s*(hw-.95-pw/2),px0=pc-pw/2,px1=pc+pw/2,py=.72
  const free0=s>0?xa:px1,free1=s>0?px0:xb,n=max(1,round((free1-free0)/2))
  for(let i=0;i<n;i++)win(free0+(free1-free0)*(i+.5)/n,y0,zf+.62,.92,1.42,i%2,i%2===0)
  g.sign(pc-.62,zf+.02,pc+.62,zf+2.16,y0-.05,T.DOOR,rgb(.95,.72,.5))
  if(near)for(const e of [-1,1])win(pc+e*(pw/2-.55),y0,zf+.7,.55,1.25)
  posts(px0+.12,px1-.12,py+.12,y0-.1,2,0,zf)
  g.box(px0,py,zf-.2,px1,y0,zf,T.WOOD,mul(timber,.78),1.5,near?'flrtd':'flrt')
  const zp=zf+2.35
  for(const x of [px0+.1,px1-.1])g.box(x-.09,py+.03,zf,x+.09,py+.21,zp,T.WOOD,trim,1.4,'flrb',{flat:true})
  // Railings with a gap for the steps
  const rail=(a,b,axis,c)=>{
    const bx=(p,q,z0,z1,t)=>axis==='x'?g.box(p,c-.03,z0,q,c+.03,z1,T.WOOD,t,1.2,'flrbt',{flat:true}):g.box(c-.03,p,z0,c+.03,q,z1,T.WOOD,t,1.2,'flrbt',{flat:true})
    bx(a,b,zf+.8,zf+.88,trim)
    if(near)for(let q=a+.09;q<b;q+=.19)bx(q-.03,q+.03,zf,zf+.8,mul(trim,.94));else bx(a,b,zf+.1,zf+.75,mul(trim,.8))
  }
  rail(px0+.2,pc-.68,'x',py+.1);rail(pc+.68,px1-.2,'x',py+.1);rail(py+.2,y0,'y',px0+.1);rail(py+.2,y0,'y',px1-.1)
  // Tiled concrete steps, the pride of a Melaka house
  const st=near?6:3,cols=[rgb(.95,.35,.28),rgb(1,.86,.4),rgb(.3,.62,.72)]
  for(let i=0;i<st;i++){const z=zf*(i+1)/st-.02,y=py-.0-(st-i)*.27*(6/st)*.9;g.box(pc-.62-(st-i)*.05,y,.06,pc+.62+(st-i)*.05,py,z,T.PLASTER,near?cols[i%3]:rgb(1,.8,.6),1.4,'flrt',{flat:true})}
  // Gabled roof with deep eaves. ax='x' runs the ridge along the street.
  const roofing=(x0,x1,ya,yb,z,h,ax,o)=>{
    const t=.09,under=mul(timber,.7)
    if(ax==='x'){
      const m=(ya+yb)/2
      g.quad([x0,ya,z],[x1,ya,z],[x1,m,z+h],[x0,m,z+h],rt,roof,{scale:rs,cell:2.4});g.quad([x1,yb,z],[x0,yb,z],[x0,m,z+h],[x1,m,z+h],rt,roof,{scale:rs,cell:2.4})
      if(near){g.quad([x1,ya,z-t],[x0,ya,z-t],[x0,m,z+h-t],[x1,m,z+h-t],T.WOOD,under,{scale:2,cell:2.4});g.quad([x0,yb,z-t],[x1,yb,z-t],[x1,m,z+h-t],[x0,m,z+h-t],T.WOOD,under,{scale:2,cell:2.4})}
      g.box(x0,ya-.04,z-.24,x1,ya,z+.03,T.WOOD,trim,1.4,'flrbtd',{flat:true})
      if(near)for(let q=x0+.12;q<x1-.1;q+=.3)g.poly([[q,ya-.05,z-.24],[q+.12,ya-.05,z-.42],[q+.24,ya-.05,z-.24]],T.WOOD,trim,[[0,0],[.1,0],[.2,0]],[0,-1,0])
      for(const [x,e] of [[x0,-1],[x1,1]]){
        const p=[[x-e*o,ya+.5*o,z],[x-e*o,yb-.5*o,z],[x-e*o,m,z+h-.12]];g.poly(e<0?[p[1],p[0],p[2]]:p,T.LOUVRE,mul(shutter,1.05),[[0,0],[3,0],[1.5,1.4]])
        for(const [ys,yo] of [[ya,m],[yb,m]]){const a=[x,ys,z-.12],b=[x,yo,z+h-.1];const q=[a,b,[x,yo,z+h+.14],[x,ys,z+.12]];const fwd=(ys<yo)===(e>0);g.quad(...(fwd?q:[q[1],q[0],q[3],q[2]]),T.WOOD,trim,{scale:1.4,flat:true});if(near)g.quad(...(fwd?[q[1],q[0],q[3],q[2]]:q).map(v=>[v[0]-e*.04,v[1],v[2]]),T.WOOD,trim,{scale:1.4,flat:true})}
        if(near){g.tube([x,m-.12,z+h-.1],[x+e*.06,m+.34,z+h+.62],.045,.02,4,T.WOOD,trim);g.tube([x,m+.12,z+h-.1],[x+e*.06,m-.34,z+h+.62],.045,.02,4,T.WOOD,trim)}
      }
      g.box(x0,m-.1,z+h-.06,x1,m+.1,z+h+.08,rt,mul(roof,.8),1,'fbt',{flat:true})
    }else{
      const m=(x0+x1)/2
      g.quad([x0,yb,z],[x0,ya,z],[m,ya,z+h],[m,yb,z+h],rt,roof,{scale:rs,cell:2.4});g.quad([x1,ya,z],[x1,yb,z],[m,yb,z+h],[m,ya,z+h],rt,roof,{scale:rs,cell:2.4})
      if(near){g.quad([x0,ya,z-t],[x0,yb,z-t],[m,yb,z+h-t],[m,ya,z+h-t],T.WOOD,under,{scale:2,cell:2.4});g.quad([x1,yb,z-t],[x1,ya,z-t],[m,ya,z+h-t],[m,yb,z+h-t],T.WOOD,under,{scale:2,cell:2.4})}
      // Fan-shaped gable screen
      const yy=ya+o,N=near?9:1,w=(x1-x0)/2-.5
      for(let q=0;q<N;q++){const a=m-w+2*w*q/N,b=m-w+2*w*(q+1)/N;g.poly([[a,yy,z],[b,yy,z],[m,yy,z+h-.25]],T.BOARDS,q%2?mul(shutter,1.1):trim,[[0,0],[.3,0],[.15,1.2]])}
      if(near)g.box(x0+.45,yy-.06,z-.2,x1-.45,yy+.06,z+.02,T.WOOD,trim,1.4,'flrbtd',{flat:true})
      for(const [xs,e] of [[x0,-1],[x1,1]]){const q=[[xs,ya,z-.12],[m,ya,z+h-.1],[m,ya,z+h+.14],[xs,ya,z+.12]];g.quad(...(e<0?q:[q[1],q[0],q[3],q[2]]),T.WOOD,trim,{scale:1.4,flat:true})}
      if(near){g.tube([m-.12,ya,z+h-.1],[m+.34,ya-.06,z+h+.62],.045,.02,4,T.WOOD,trim);g.tube([m+.12,ya,z+h-.1],[m-.34,ya-.06,z+h+.62],.045,.02,4,T.WOOD,trim)}
    }
  }
  roofing(xa-.6,xb+.6,y0-.75,y1+.75,ze-.12,3.05,'x',.62)
  roofing(px0-.5,px1+.5,py-.55,(y0+y1)/2-.5,zp,2.05,'y',.5)
  if(sign){const w=min(2.6,pw-.8);g.sign(pc-w/2,zp-.62,pc+w/2,zp-.62+w/4.6,py-.0,sign);if(near)g.box(pc-w/2-.05,py+.01,zp-.67,pc+w/2+.05,py+.07,zp-.57+w/4.6,T.WOOD,mul(timber,.6),1,'flrbtd',{flat:true})}
  if(near){
    // Potted plants and a water jar by the steps
    for(const [x,y,t] of [[pc-1.35,.42,53],[pc+1.4,.4,T.LEAF],[-s*(hw-.6),.55,54],[-s*(hw-1.35),.5,T.LEAF]]){g.lathe(x,y,[[.13,.06],[.2,.12],[.24,.36],[.2,.42]],7,T.SAND,rgb(.86,.45,.32));g.lathe(x,y,[[.05,.4],[.33,.55],[.36,.8],[.2,1],[0,1.08]],7,t,W,1)}
    g.lathe(pc+s*-.98,.5,[[.16,.06],[.31,.24],[.33,.44],[.2,.62],[.23,.68]],9,T.SAND,rgb(.62,.38,.25))
  }
}

// ------------------------------------------------------------ surau, menara
const onion=(r,z,h)=>[[r*.86,z],[r*1.02,z+h*.13],[r*1.06,z+h*.27],[r*.96,z+h*.43],[r*.72,z+h*.6],[r*.42,z+h*.75],[r*.17,z+h*.89],[r*.05,z+h]]
const GOLD=rgb(1.15,.92,.36),GREEN=rgb(.3,.74,.5),IVORY=rgb(1.1,1.09,1.02)
function crescent(g,x,y,z,r){
  g.tube([x,y,z-.1],[x,y,z+r*1.1],.05,.04,5,T.GOLD,GOLD);g.lathe(x,y,[[0,z+r*.2],[r*.22,z+r*.42],[0,z+r*.64]],6,T.GOLD,GOLD)
  const n=g.near?12:6,c=z+r*2.05,P=(a,q,yy)=>[x+q*cos(a),yy,c+q*sin(a)]
  for(let i=0;i<n;i++){
    // Open towards the top right
    const a=PI*.33-2*PI*.82*i/n,b=PI*.33-2*PI*.82*(i+1)/n,t=i/n,u=(i+1)/n,wa=r*.34*sin(PI*t),wb=r*.34*sin(PI*u)
    const o0=P(a,r,y-.05),o1=P(b,r,y-.05),i0=P(a,r-wa,y-.05),i1=P(b,r-wb,y-.05),k=v=>[v[0],y+.05,v[2]]
    g.quad(o1,o0,i0,i1,T.GOLD,GOLD,{flat:true});g.quad(k(o0),k(o1),k(i1),k(i0),T.GOLD,GOLD,{flat:true})
    g.quad(o0,o1,k(o1),k(o0),T.GOLD,GOLD,{flat:true});g.quad(i1,i0,k(i0),k(i1),T.GOLD,GOLD,{flat:true})
  }
}
function surau(g){
  const {near}=g,hw=5.7,y0=2.1,y1=11.6,zf=.62,ze=5.1
  g.box(-hw,0,-7.4,hw,12.6,zf,T.CONCRETE,rgb(.92,.91,.88),2.4,near?'flrbt':'flrt',{cell:4})
  g.quad([-hw,0,zf+.01],[hw,0,zf+.01],[hw,y0,zf+.01],[-hw,y0,zf+.01],T.FLAG,rgb(.96,.98,.95),{scale:2})
  for(let i=0;i<3;i++)g.box(-2.2,-.3*(3-i),-.1,2.2,0,zf*(i+1)/3,T.PLASTER,mul(IVORY,.92),2,'flrt',{flat:true})
  g.box(-hw+.35,y0,zf,hw-.35,y1,ze,T.PLASTER,IVORY,3,'flrb')
  // Arcade: five pointed arches
  const n=5,w=(2*hw-.5)/n,x0=-hw+.25,ay=.3
  for(let k=0;k<=n;k++){const x=x0+k*w;g.box(x-.2,ay-.2,zf,x+.2,ay+.2,3.1,T.PLASTER,IVORY,2,near?'flrb':'flr');if(near){g.box(x-.26,ay-.26,zf,x+.26,ay+.26,zf+.3,T.PLASTER,GREEN,1,'flrbt');g.box(x-.27,ay-.27,2.86,x+.27,ay+.27,3.1,T.PLASTER,GREEN,1,'flrbtd')}}
  for(let k=0;k<n;k++){
    const a=x0+k*w+.2,b=a+w-.4,m=(a+b)/2,N=near?12:4
    const z=t=>{const q=abs(2*t-1);return 3.1+.92*(1-q**1.9)**.62+(1-q)*.22}
    for(let i=0;i<N;i++){
      const s=i/N,t=(i+1)/N,xs=a+(b-a)*s,xt=a+(b-a)*t
      g.quad([xs,ay-.17,z(s)],[xt,ay-.17,z(t)],[xt,ay-.17,4.62],[xs,ay-.17,4.62],T.PLASTER,IVORY,{scale:3,flat:true})
      if(near){g.quad([xt,ay+.17,z(t)],[xs,ay+.17,z(s)],[xs,ay+.17,4.62],[xt,ay+.17,4.62],T.PLASTER,IVORY,{scale:3,flat:true});g.quad([xs,ay+.17,z(s)],[xt,ay+.17,z(t)],[xt,ay-.17,z(t)],[xs,ay-.17,z(s)],T.PLASTER,GREEN,{scale:2,flat:true})
        g.quad([xs,ay-.2,z(s)],[xt,ay-.2,z(t)],[xt,ay-.2,z(t)+.13],[xs,ay-.2,z(s)+.13],T.PLASTER,GREEN,{scale:2,flat:true})}
    }
    const c=x0+(k+.5)*w
    if(k===2){g.sign(c-.8,zf,c+.8,zf+2.5,y0-.05,T.DOOR,rgb(.95,.75,.5));g.sign(c-.8,zf+2.55,c+.8,zf+3.3,y0-.05,T.LATTICE,W,1)}
    else{g.sign(c-.62,zf+.5,c+.62,zf+2.95,y0-.05,T.LATTICE,W,1);if(near)g.box(c-.74,y0-.1,zf+.38,c+.74,y0,zf+.5,T.PLASTER,GREEN,2,'flrt')}
    g.box(x0+k*w,ay-.17,3.1,x0+k*w+.2,ay+.17,4.62,T.PLASTER,IVORY,2,'fb');g.box(x0+(k+1)*w-.2,ay-.17,3.1,x0+(k+1)*w,ay+.17,4.62,T.PLASTER,IVORY,2,'fb')
  }
  for(const s of [-1,1]){const x=s*(hw-.25);const q=[[x,ay,3.1],[x,y0,3.1],[x,y0,4.62],[x,ay,4.62]];g.quad(...(s>0?q:[q[1],q[0],q[3],q[2]]),T.PLASTER,IVORY,{scale:3})
    for(let k=0;k<4;k++){const y=y0+1.3+k*2.35,a=s*(hw-.35+.04),r=[[a,y-.5,1.2],[a,y+.5,1.2],[a,y+.5,3.7],[a,y-.5,3.7]];g.quad(...(s>0?r:[r[1],r[0],r[3],r[2]]),T.LATTICE,W,{flat:true,lit:1})}}
  // Eaves band, sign and parapet
  g.box(-hw-.15,ay-.5,4.62,hw+.15,y1+.15,4.86,T.PLASTER,GREEN,2.4,'flrbtd',{cell:3})
  g.box(-hw,ay-.3,4.86,hw,y1,5.35,T.PLASTER,IVORY,2.6,'flrbt',{cell:3})
  g.sign(-1.9,3.72,1.9,3.72+.83,ay-.24,T.SURAU);g.box(-1.96,ay-.23,3.66,1.96,ay-.17,4.61,T.IRON,GOLD,1,'flrtd',{flat:true})
  if(near)for(let k=0;k<17;k++){const x=-hw+.3+k*(2*hw-.6)/16;g.box(x-.14,ay-.3,5.35,x+.14,ay-.12,5.62,T.PLASTER,IVORY,1,'flrbt',{flat:true});g.poly([[x-.14,ay-.3,5.62],[x+.14,ay-.3,5.62],[x,ay-.21,5.84]],T.PLASTER,GREEN,[[0,0],[.2,0],[.1,.1]])}
  // Main dome over the hall, small ones on the corners
  const N=near?28:12,cy=6.2
  g.lathe(0,cy,[[3.05,5.3],[3.05,6.35],[3.2,6.42],[3.2,6.6],[2.85,6.68]],N,T.PLASTER,IVORY,3)
  if(near)for(let k=0;k<12;k++){const a=2*PI*k/12,c=cos(a),s=sin(a),r=3.075,t=[-s,c],P=(q,z)=>[r*c+t[0]*q,cy+r*s+t[1]*q,z];g.quad(P(-.36,5.46),P(.36,5.46),P(.36,6.2),P(-.36,6.2),T.LATTICE,W,{flat:true,lit:1})}
  g.lathe(0,cy,onion(3,6.66,4.3),N,T.GOLD,GOLD,1.6);crescent(g,0,cy,10.95,.5)
  for(const s of [-1,1])for(const y of near?[ay+.45,y1-.75]:[ay+.45]){g.lathe(s*(hw-.62),y,[[.62,5.3],[.62,5.95],[.7,6],[.7,6.1]],near?12:7,T.PLASTER,IVORY,2);g.lathe(s*(hw-.62),y,onion(.62,6.1,1.25),near?12:7,T.GOLD,GOLD,1);if(near)g.tube([s*(hw-.62),y,7.3],[s*(hw-.62),y,7.75],.03,.015,4,T.GOLD,GOLD)}
}
function menara(g){
  const {near}=g,n=near?16:8,cy=2.15
  g.box(-1.85,cy-1.85,-7.4,1.85,cy+1.85,.5,T.CONCRETE,rgb(.92,.91,.88),2.4,'flrbt',{cell:4})
  g.box(-1.45,cy-1.45,.5,1.45,cy+1.45,7.4,T.PLASTER,IVORY,3,'flrb')
  g.sign(-.55,.5,.55,2.7,cy-1.49,T.DOOR,rgb(.95,.75,.5))
  for(const z of [3.4,5.4]){g.sign(-.42,z,.42,z+1.45,cy-1.49,T.LATTICE,W,1);for(const s of [-1,1]){const x=s*1.49,q=[[x,cy-.42,z],[x,cy+.42,z],[x,cy+.42,z+1.45],[x,cy-.42,z+1.45]];g.quad(...(s>0?q:[q[1],q[0],q[3],q[2]]),T.LATTICE,W,{flat:true,lit:1})}}
  const ring=(r,z,h)=>g.lathe(0,cy,[[r*.82,z-.3],[r,z],[r,z+h],[r*.82,z+h+.02]],n,T.PLASTER,GREEN,2)
  g.box(-1.62,cy-1.62,7.4,1.62,cy+1.62,7.66,T.PLASTER,GREEN,2,'flrbtd')
  g.lathe(0,cy,[[1.24,7.66],[1.12,16.2]],n,T.PLASTER,IVORY,3);ring(1.34,12,.24)
  if(near)for(const z of [9,13.4])for(let k=0;k<4;k++){const a=k*PI/2-PI/2,c=cos(a),s=sin(a),r=1.2,P=(q,y)=>[r*c-s*q,cy+r*s+c*q,y];g.quad(P(-.27,z),P(.27,z),P(.27,z+1.5),P(-.27,z+1.5),T.LATTICE,W,{flat:true,lit:1})}
  // Balcony
  g.lathe(0,cy,[[1.12,16],[1.95,16.7],[1.95,16.92],[1.9,16.94],[1.9,17.7],[1.98,17.72],[1.98,17.84],[1.82,17.84],[1.82,16.95],[.9,16.95]],n,T.PLASTER,IVORY,2.5)
  for(let k=0;k<8;k++){const a=2*PI*(k+.5)/8;g.tube([1.25*cos(a),cy+1.25*sin(a),16.9],[1.25*cos(a),cy+1.25*sin(a),19.7],.12,.12,near?6:4,T.PLASTER,IVORY,2)}
  g.lathe(0,cy,[[.72,16.95],[.72,19.7]],near?10:6,T.LATTICE,W,1.4)
  g.lathe(0,cy,[[1.2,19.55],[1.75,19.7],[1.75,19.92],[1.3,20.05],[1.2,20.9]],n,T.PLASTER,IVORY,2.5);ring(1.32,20.8,.16)
  g.lathe(0,cy,onion(1.22,20.98,2.75),n,T.GOLD,GOLD,1.4);crescent(g,0,cy,23.7,.44)
}
// ------------------------------------------------------------ gateway
function gerbang(g){
  const {near}=g,maroon=rgb(.72,.2,.18),roof=rgb(.95,.93,.9)
  const hip=(x,y,z,wx,wy,h)=>{
    // Upswept corners, two courses
    const e=.28,p=(sx,sy)=>[x+sx*wx,y+sy*wy,z+e],m=(sx,sy)=>[x+(sx?sx*wx*.98:0),y+(sy?sy*wy*.98:0),z],t=[x,y,z+h]
    const rim=[[-1,-1],[1,-1],[1,1],[-1,1]]
    for(let k=0;k<4;k++){const a=rim[k],b=rim[(k+1)%4],c=[(a[0]+b[0])/2,(a[1]+b[1])/2],pa=p(...a),pb=p(...b),pc=m(...c),i=v=>lerp(v,t,.55).map((q,j)=>j===2?q-.22*h:q)
      for(const [u,v] of [[pa,pc],[pc,pb]]){g.quad(u,v,i(v),i(u),T.TILE,roof,{scale:1.3,flat:true});g.poly([i(u),i(v),t],T.TILE,roof,[[0,0],[1,0],[.5,1]]);if(near)g.quad(v,u,add(u,[0,0,-.0]),add(v,[0,0,-.0]),T.WOOD,maroon,{flat:true})}
      if(near)g.quad(pb,pa,lerp(pa,[x,y,z],.6),lerp(pb,[x,y,z],.6),T.WOOD,mul(maroon,.7),{scale:2,flat:true})
    }
    g.lathe(x,y,[[.08,z+h-.1],[.14,z+h+.12],[.04,z+h+.5],[0,z+h+.75]],6,T.GOLD,GOLD)
  }
  for(const s of [-1,1]){
    const x=s*6.75
    g.box(x-1.2,-1,-7.4,x+1.2,1,.7,T.CONCRETE,rgb(.9,.88,.84),2.2,near?'flrbt':'flrbt',{cell:4})
    g.box(x-.72,-.62,.7,x+.72,.62,6.2,T.PLASTER,rgb(1.1,1.04,.9),2.4,'flrb')
    for(const q of [-1,1]){g.sign(x-.48,1.1,x+.48,2.9,-.66,T.LATTICE,W,1);g.quad([x+.48,.66,1.1],[x-.48,.66,1.1],[x-.48,.66,2.9],[x+.48,.66,2.9],T.LATTICE,W,{flat:true,lit:1})}
    if(near){for(const z of [3.2,5.9])g.box(x-.8,-.7,z,x+.8,.7,z+.18,T.PLASTER,maroon,2,'flrbtd');for(let k=0;k<4;k++)g.box(x-.6+k*.32,-.66,3.6,x-.6+k*.32+.2,.66,5.7,T.PLASTER,maroon,2,'fb',{flat:true})}
    hip(x,0,8.35,1.65,1.35,1.15);g.box(x-.6,-.5,6.2,x+.6,.5,8.6,T.PLASTER,rgb(1.1,1.04,.9),2.4,'flrb')
  }
  g.box(-6.2,-.34,5.95,6.2,.34,6.2,T.PLASTER,maroon,2.4,'fbtd');g.box(-6.2,-.3,6.2,6.2,.3,7.75,T.PLASTER,rgb(1.1,1.04,.9),2.4,'fbt')
  g.box(-6.2,-.4,7.75,6.2,.4,7.95,T.PLASTER,maroon,2.4,'fbtd')
  g.sign(-5.35,6.32,-.12,7.66,-.34,T.WELCOME);g.sign(.12,6.32,5.35,7.66,-.34,T.NAME)
  g.quad([2.65,.34,6.32],[-2.65,.34,6.32],[-2.65,.34,7.66],[2.65,.34,7.66],T.BYE,W,{flat:true})
  hip(0,0,8.3,2.6,1.2,1.35);g.box(-1.7,-.42,7.95,1.7,.42,8.55,T.PLASTER,rgb(1.1,1.04,.9),2.4,'fblr')
}
// ------------------------------------------------------------ coconut palm
function palm(g){
  const {near}=g,bark=rgb(.78,.72,.64),H=7.4,lean=t=>[.95*t*t,.18*sin(t*3),-.6+(H+.6)*t],n=near?9:4
  for(let i=0;i<n;i++){const r=t=>.2-.085*t+.16*max(0,.12-t)*4;g.tube(lean(i/n),lean((i+1)/n),r(i/n),r((i+1)/n),near?7:4,T.CONCRETE,i%2?bark:mul(bark,.88),.7)}
  const top=lean(1),count=near?19:10
  for(let k=0;k<count;k++){
    const a=k*2.399963,young=k/count,up=.95-1.25*young,L=3+.45*sin(k*5.1),dir=[cos(a),sin(a)]
    const at=t=>[top[0]+dir[0]*L*t*(1-.13*t),top[1]+dir[1]*L*t*(1-.13*t),top[2]+.12+L*(up*t-(1.02+.25*young)*t*t)]
    const tint=mul(rgb(1.02,1.12,.62),.82+.3*(1-young)),m=near?13:4,side=[-dir[1],dir[0]]
    for(let i=0;i<m;i++){
      const t0=(i+.55)/m*.97,t1=min(1,t0+(near?1.5:1.25)/m),p=at(t0),q=at(t1)
      const wide=.86*sin(PI*min(1,.2+.8*t0))**.6+.1
      for(const s of [-1,1]){
        const e=[q[0]+side[0]*s*wide,q[1]+side[1]*s*wide,q[2]-.5*wide-.09],f=lerp(p,q,.7)
        const uv=[[.1+.07*i,0],[.2+.07*i,.1],[.15+.07*i,.9]],nn=norm([side[0]*s*.35,side[1]*s*.35,.9])
        const pts=s>0?[p,e,f]:[p,f,e]
        g.poly(pts,T.LEAF,tint,uv,nn);g.poly([pts[0],pts[2],pts[1]],T.LEAF,mul(tint,.86),uv,nn.map((v,j)=>j===2?-v:v))
      }
    }
    if(near)for(let i=0;i<3;i++)g.tube(at(i/3),at((i+1)/3),.035-.009*i,.026-.008*i,3,T.WOOD,rgb(.95,1,.5))
  }
  if(near)for(let k=0;k<5;k++){const a=k*1.35;g.lathe(top[0]+.27*cos(a),top[1]+.27*sin(a),[[0,top[2]-.42],[.13,top[2]-.33],[.15,top[2]-.18],[.07,top[2]-.05],[0,top[2]-.02]],6,46,rgb(1,.95,.5))}
}

const U=(paint,sign,o={})=>({paint,sign,...o})
const red=rgb(.9,.24,.2),blue=rgb(.28,.46,.86),grn=rgb(.25,.62,.4)
const brown=rgb(.52,.33,.22),navy=rgb(.34,.5,.72),wine=rgb(.68,.3,.3),forest=rgb(.36,.6,.46)
const plan={
  Luna:g=>shophouse(g,12,[U('cream',32,{shop:'open',shutter:forest,awning:red,hang:44,gable:1}),U('sky',24,{shutter:navy,gable:0})]),
  Fiori:g=>shophouse(g,8.6,[U('rose',28,{shop:'open',shutter:forest,awning:grn,gable:1}),U('white',42,{shop:'shutter',shutter:wine,gable:2})]),
  Albergo:g=>shophouse(g,16.5,[U('butter',27,{shutter:brown,gable:0}),U('butter',27,{shutter:brown,gable:1,hang:27}),U('butter',32,{shop:'open',shutter:brown,gable:0,awning:red})],{three:true}),
  Stella:g=>rumah(g,11,{side:-1,sign:35,timber:rgb(.66,.44,.3),roof:rgb(.72,.36,.28)}),
  Belvedere:g=>shophouse(g,14,[U('mint',26,{shop:'open',shutter:wine,awning:blue,gable:1}),U('coral',31,{shutter:brown,gable:2}),U('cream',34,{shutter:navy,gable:0})]),
  Cicli:g=>shophouse(g,9.2,[U('sky',39,{shop:'open',shutter:navy,gable:0}),U('butter',30,{shop:'shutter',roller:rgb(.62,.68,.72),shutter:wine,gable:2})]),
  Sole:g=>shophouse(g,11.2,[U('peach',38,{shop:'open',shutter:wine,awning:rgb(.8,.3,.6),gable:2}),U('teal',36,{shop:'open',shutter:rgb(1,.96,.86),gable:1})]),
  Gelato:g=>shophouse(g,10.4,[U('mint',25,{shop:'open',shutter:rgb(1,.96,.86),awning:grn,gable:1}),U('lilac',38,{shop:'shutter',roller:rgb(.6,.75,.6),shutter:navy,gable:0})]),
  Pane:g=>shophouse(g,8.75,[U('coral',24,{shop:'open',shutter:rgb(1,.96,.86),awning:red,hang:44,gable:0}),U('cream',36,{shutter:forest,gable:1})]),
  Castello:g=>rumah(g,10.1,{side:1,timber:rgb(.98,.86,.6),roof:rgb(.42,.52,.6),shutter:rgb(.35,.55,.8)}),
  Rocca:g=>rumah(g,13.8,{side:-1,sign:37,timber:rgb(.55,.36,.25),roof:rgb(.98,.95,.9),zinc:false,shutter:rgb(.86,.68,.36),floor:1.8}),
  Libri:g=>shophouse(g,12.2,[U('white',34,{shutter:navy,awning:blue,gable:2}),U('peach',28,{shop:'open',shutter:forest,gable:1})]),
  Alba:g=>shophouse(g,13.3,[U('olive',33,{shutter:brown,gable:0}),U('cream',29,{shop:'open',shutter:wine,awning:rgb(1.05,.8,.2),gable:1}),U('sky',26,{shop:'shutter',shutter:navy,gable:2})]),
  Rosa:g=>rumah(g,9.4,{side:-1,timber:rgb(.62,.86,.78),roof:rgb(.74,.4,.3),shutter:rgb(1.02,.92,.62)}),
  Pineta:g=>rumah(g,10.3,{side:1,timber:rgb(.78,.56,.38),roof:rgb(.5,.62,.5),shutter:rgb(.82,.36,.28)}),
  SanLuca:g=>shophouse(g,9.35,[U('teal',30,{shop:'open',shutter:rgb(1,.96,.86),gable:1}),U('rose',39,{shutter:forest,gable:0})]),
  Bottega:g=>shophouse(g,10.1,[U('butter',36,{shop:'open',shutter:forest,awning:grn,gable:1}),U('sky',25,{shop:'open',shutter:wine,gable:2})]),
  DuePini:g=>shophouse(g,13.2,[U('cream',29,{shop:'open',shutter:forest,awning:rgb(1.05,.8,.2),hang:44,gable:1}),U('mint',32,{shop:'open',shutter:brown,gable:0}),U('coral',31,{shutter:navy,gable:2})]),
  Cappella:surau,Torre:menara,Porta:gerbang,cypress:palm
}

// ------------------------------------------------------------ container
const file=readFileSync(input),dv=new DataView(file.buffer,file.byteOffset,file.length),num=dv.getUint32(4,true)
const entries=[];let o=8
for(let k=0;k<num;k++){
  const name=file.subarray(o,o+32).toString().split('\0')[0],c=dv.getUint32(o+32,true),n=dv.getUint32(o+36,true),size=40+c*18+n*2
  entries.push({name,count:c,raw:file.subarray(o,o+size)});o+=size
}
const rows=dv.getUint32(o+4,true),width=dv.getUint32(o+8,true),baked=inflateSync(file.subarray(o+12));let q=0
for(const e of entries){e.shelter=baked.subarray(q,q+e.count*4);q+=e.count*4}
const lightmap=baked.subarray(q)
// A texel in the unused last row of the runtime atlas always stays lit.
const OPEN=[2047*8+4,4095*8+4]
let seed=1
function pack(name,g,far){
  const n=g.v.length;if(n>65535)throw Error(name+' too large')
  let shade=null
  if(name!=='cypress'){
    const t=new Float32Array(g.i.length*3),p=new Float32Array(n*6)
    g.i.forEach((v,i)=>t.set(g.v[v].p,i*3));g.v.forEach((v,i)=>{p.set(v.p,i*6);p.set(v.n,i*6+3)})
    writeFileSync('/tmp/k.in',Buffer.concat([Buffer.from(new Int32Array([g.i.length/3,n]).buffer),Buffer.from(t.buffer),Buffer.from(p.buffer)]))
    execFileSync(aoTool,['/tmp/k.in','/tmp/k.out']);shade=readFileSync('/tmp/k.out')
  }
  const b=Buffer.alloc(40+n*18+g.i.length*2);b.write(name+(far?'.far':''),0);b.writeUInt32LE(n,32);b.writeUInt32LE(g.i.length,36)
  const sh=Buffer.alloc(n*4)
  g.v.forEach((v,i)=>{
    const a=40+i*18,board=v.tile>=24&&v.tile<=45&&v.tile!==43||v.tile===55||v.tile===56,k=board?1.12:shade?.34+.66*(shade[i]/255)**.85:1,glass=v.tile>=9&&v.tile<=11||v.tile===15||v.tile===63
    v.p.forEach((c,j)=>b.writeInt16LE(round(c*512),a+j*2));v.uv.forEach((c,j)=>b.writeInt16LE(max(-32768,min(32767,round(c*512))),a+6+j*2))
    v.n.forEach((c,j)=>b.writeInt8(round(max(-1,min(1,c))*127),a+10+j));b[a+13]=v.tile
    v.tint.forEach((c,j)=>b[a+14+j]=max(0,min(name==='cypress'?226:244, /* the game multiplies by up to 1.12 */ round(c*220*(glass?.4+.6*k:k)))));b[a+17]=v.lit?1:0
    sh.writeUInt16LE(OPEN[0],i*4);sh.writeUInt16LE(OPEN[1],i*4+2)
  })
  g.i.forEach((v,i)=>b.writeUInt16LE(v,40+n*18+i*2))
  return {name:name+(far?'.far':''),raw:b,shelter:sh,count:n}
}
const result=entries.map(e=>{
  const far=e.name.endsWith('.far'),name=e.name.replace('.far','')
  if(!plan[name])return e
  const g=new Mesh(!far);plan[name](g);const r=pack(name,g,far)
  console.log(r.name.padEnd(16),String(e.count).padStart(6),'->',String(r.count).padStart(6),g.i.length/3)
  return r
})
const head=Buffer.alloc(8);head.write('SER1');head.writeUInt32LE(result.length,4)
const tail=Buffer.alloc(12);tail.write('AOM1');tail.writeUInt32LE(rows,4);tail.writeUInt32LE(width,8)
const body=Buffer.concat([head,...result.map(e=>e.raw)])
if(body.length%2)throw Error('odd')
writeFileSync(output,Buffer.concat([body,tail,deflateSync(Buffer.concat([...result.map(e=>e.shelter),lightmap]),{level:9})]))
