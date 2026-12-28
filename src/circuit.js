// Draws the circuit. Cars, cockpit, light, sky, weather, crashes and lenses are
// the same as on the road; only the world around them is different, so none of
// the road's scenery files are fetched here.
import * as T from 'three'
import {Renderer,target} from './renderer.js'
import {handheld,SurfaceImages} from './surface-images.js'
import {LightRig,makeSky,fetchMaps} from './light.js'
import {ondaData} from './onda.js'
import {fetchFleet} from './fleet.js'
import {vehicleData} from './motor.js'
import {Rival} from './rival.js'
import {ContactTrails} from './contact-trails.js'
import {Rainfall} from './weather.js'
import {CrashFX} from './crash-fx.js'
import {loadCockpit} from './cockpit.js'
import {loadLampGlass} from './lamp-glass.js'
import {SunCache} from './sun-cache.js'
import {circuitMaterials} from './circuit-surface.js'
import {buildCircuit,drawBoards} from './circuit-world.js'
import {buildCity,citySheet} from './city-world.js'
import {onCity} from './venue.js'

const files=['weather','chip','fields','beads','treeline.webp','luce.webp','tramonto.webp','aretes.webp']
// Stands in for scenery the circuit does not have.
const idle=()=>({root:new T.Group(),sets:[],update(){},populate(){},selectPass(){},reset(){},sync(){},begin(){},end(){},apply(){},warm(){},configure(){}})

export class CircuitRenderer extends Renderer{
  constructor(canvas,report){
    super(canvas,report)
    this.bands=idle();this.barriers=idle()
    this.reflectionCrop=false
    this.trafficReach=460
    this.anchor=new T.Vector3()
  }
  async prepare(index=0,redraw){
    this.handheld=handheld(globalThis.matchMedia?.('(pointer:coarse)').matches,this.canvas.clientWidth,this.canvas.clientHeight)
    const images=this.images=new SurfaceImages(this.handheld,index,this.r.capabilities.maxTextureSize,redraw)
    let count=0
    const notify=()=>this.report?.(++count/(files.length+7))
    for(const name of ['landscape','forte','cascade','observatory','timing','porto','wings','villages','funivia','stella','crinale','bridges','tunnels','nature','soil','ivy','sprigs','understory','riva','basin','leaves'])this[name]=idle()
    const [maps,data,lite,wind]=await Promise.all([fetchMaps(files,notify,images),
      vehicleData(0).then(v=>{notify();return v}),fetchFleet(vehicleData).then(v=>{notify();return v}),ondaData()])
    maps.onda={value:wind}
    this.trafficData=lite
    this.rival=new Rival(this.scene,lite)
    this.trafficPool=new Map();this.localCars=[]
    this.standby=lite.map(()=>[])
    this.trafficLookup=t=>this.trafficPool.get(t)
    this.preloadMaps=Object.keys(maps)
    this.rig=new LightRig(maps)
    this.u=this.rig.u
    this.u.rangeHeight.value=onCity?.2:.36 // low hills, far away
    this.u.lagoMap={value:null};this.u.lagoVP={value:new T.Matrix4()}
    this.sky=makeSky(this.u)
    this.scene.add(this.sky)
    this.trails=new ContactTrails(this.scene,this.u)
    this.precipitation=new Rainfall(this.scene,this.u)
    this.crashes=new CrashFX(this.scene,this.u)
    this.u.crashLight={value:this.crashes.heat}
    const [cockpit,lampGlass]=await Promise.all([loadCockpit(this.u).then(v=>{notify();return v}),loadLampGlass(this.u).then(v=>{notify();return v})])
    this.cockpit=cockpit;this.lampGlass=lampGlass
    this.scene.add(cockpit.root,lampGlass.root)
    this.u.sight.value=this.sight(this.view)
    this.shadowCamera=new T.OrthographicCamera(-55,55,33,-33,1,238)
    this.sunCache=new SunCache()
    this.shadowDepth=new T.MeshDepthMaterial({side:T.DoubleSide})
    this.shadowDepth.colorWrite=false
    this.mirrorTex=target(720,405,false,true)
    this.mirrorCamera=new T.PerspectiveCamera()
    for(const l of [3,4,5,8])this.mirrorCamera.layers.enable(l)
    this.u.mirrorMap.value=this.mirrorTex.texture
    this.cubeTarget=new T.WebGLCubeRenderTarget(256,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
    this.cubeCam=new T.CubeCamera(.11,1300,this.cubeTarget)
    this.u.probe.value=this.cubeTarget.texture
    this.cubeCam.layers.enable(1);this.cubeCam.layers.enable(3)
    this.materials=circuitMaterials(this.u,onCity?citySheet():drawBoards())
    this.nature.depth=this.materials.treeDepth
    const world=this.world=(onCity?buildCity:buildCircuit)(this.materials)
    this.stage.add(world)
    // Nothing in the world moves.
    world.updateMatrixWorld(true)
    world.traverse(o=>{o.matrixAutoUpdate=o.matrixWorldAutoUpdate=false})
    notify()
    this.data[0]=data
    await this.changeCar(0)
    this.setupPost()
    this.resize()
    notify()
  }
  // An open circuit is seen across, not only along.
  sight(view){return Math.max(1500,view.sight*2.4)}
  setFidelity(view,scale,mirrorScale,adaptive){
    super.setFidelity(view,scale,mirrorScale,adaptive)
    this.u.sight.value=this.sight(view)
  }
  stream(){}
  // Passes over a short stretch of road also only need what stands near it.
  visible(d,back,ahead){
    if(!this.world)return
    const reach=ahead<300?ahead+Math.max(40,back*.6):Infinity
    if(reach===this.reach&&(reach===Infinity||Math.abs(d-this.reachAt)<4))return
    this.reach=reach;this.reachAt=d
    const p=this.car.position,{solids,wood,track}=this.world.userData
    for(const g of [solids,wood,track])for(const m of g.children){
      const s=m.geometry.boundingSphere
      m.visible=reach===Infinity||s.center.distanceTo(p)-s.radius<reach
    }
  }
  draw(s,time,orbit,still){
    // The lights on the gantry go on one by one, and out together at the start.
    this.u.raceLights.value=this.redLights??0
    this.reach=undefined
    super.draw(s,time,orbit,still)
  }
}
