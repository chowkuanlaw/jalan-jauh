// Runs in the browser that tools/hutan/impostor.mjs opens.
import * as T from 'three'
window.shoot=async({bin,png,bark,crown})=>{
  const raw=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer
  const map=async s=>{
    const b=await createImageBitmap(new Blob([raw(s)]),{premultiplyAlpha:'none',colorSpaceConversion:'none',imageOrientation:'flipY'})
    const t=new T.Texture(b);t.flipY=false;t.premultiplyAlpha=false;t.wrapS=t.wrapT=T.RepeatWrapping
    t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.anisotropy=8;t.needsUpdate=true;return t
  }
  const u={leaves:{value:await map(png)},bark:{value:await map(bark)}}
  const mat=new T.ShaderMaterial({side:T.DoubleSide,uniforms:u,
    vertexShader:'attribute vec4 info;varying vec4 I;varying vec2 c;varying vec3 n;void main(){I=info;c=uv;n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec4 I;varying vec2 c;varying vec3 n;uniform sampler2D leaves,bark;void main(){
      vec3 k;float up=.5+.5*normalize(n).y;
      if(I.x>1.5){vec4 t=texture2D(leaves,c,-1.);if(t.a<.42)discard;k=t.rgb*(.5+.62*I.y)*(.82+.24*up)*I.z;}
      else{vec4 t=texture2D(bark,c);k=mix(vec3(.213,.179,.146),vec3(.393,.346,.281),t.a)*(1.+.7*(t.b-.48));
        if(I.x>1.2)k=mix(vec3(.29,.35,.12),vec3(.52,.52,.2),t.a)*(1.+.3*(t.b-.48));
        k*=I.y*I.z*.95;}
      gl_FragColor=vec4(k,1.);}`})
  const buf=raw(bin);let p=0
  const trees=crown.map(()=>{
    const [n,i]=new Uint32Array(buf,p,2);p+=8
    const v=new T.InterleavedBuffer(new Float32Array(buf,p,n*12),12);p+=n*48
    const g=new T.BufferGeometry()
    for(const [k,s,o] of [['position',3,0],['normal',3,3],['uv',2,6],['info',4,8]])g.setAttribute(k,new T.InterleavedBufferAttribute(v,s,o))
    g.setIndex(new T.BufferAttribute(new Uint32Array(buf,p,i),1));p+=i*4
    return new T.Mesh(g,mat)
  })
  const S=2048,gl=new T.WebGLRenderer({antialias:false,alpha:true,preserveDrawingBuffer:true})
  gl.outputColorSpace=T.LinearSRGBColorSpace
  gl.setSize(S,S);gl.setClearColor(0,0)
  const shot=(id,k,w,lo,hi)=>{
    const scene=new T.Scene();scene.add(trees[id])
    const cam=new T.OrthographicCamera(-w/2,w/2,(hi-lo)/2,-(hi-lo)/2,.1,90)
    const a=k*Math.PI/2,y=(hi+lo)/2
    cam.position.set(Math.sin(a)*40,y,Math.cos(a)*40);cam.lookAt(0,y,0)
    gl.render(scene,cam);return gl.domElement.toDataURL('image/png').split(',')[1]
  }
  const cards=[],flat=[]
  for(let id=0;id<crown.length;id++)for(let k=0;k<4;k++){const [w,H]=crown[id];cards.push(shot(id,k,w,-.84,H-.84))}
  // Oak, maple, fir and cypress cells become meranti, ketapang, rimba, sawit.
  if(crown.length===5)for(const id of [0,1,3,4]){const H=crown[id][1];flat.push(shot(id,1,H,-.1,H-.1))}
  return {cards,flat}
}
