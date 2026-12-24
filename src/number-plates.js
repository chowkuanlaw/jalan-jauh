// Malaysian registration plates. One small atlas, sixteen rows.
import {CanvasTexture} from 'three'
export const registrations=['WJJ 2412','VKE 1688','BQM 707','JTR 5521','PKD 318','AMG 9042','KFD 2210','NDV 63',
  'MCX 8135','CDA 4470','TBW 926','DDR 1957','RAF 3108','SYB 7764','QAA 5150','VMD 88']
// Lower edge, upper edge, nearest z and half width, in body coordinates.
const rear=[[.335,.443,2.2,.266],[.353,.461,2.28,.266],[.29,.398,2.1,.266],
  [.369,.487,2.2,.266],[.398,.516,2.29,.266],[.416,.534,2.14,.266],[.4,.508,2.33,.262],[.535,.643,2.15,.262],[.665,.773,2.1,.262]]
const front=[null,null,null,[.342,.436,-2.17,.196],[.379,.473,-2.24,.196],[.35,.446,-2.15,.196],
  null,[.44,.534,-2.14,.196],[.455,.549,-2.03,.196]]
export const plateBoxes=variant=>[rear[variant]??[0,0,0,0],front[variant]??[0,0,0,0]]
export const plateRow=t=>1+Math.floor(Math.abs((t.phase??0)*7.3+(t.grid??0)))%15
let texture
export function plateTexture(){
  if(texture||typeof document==='undefined')return texture??null
  const cn=document.createElement('canvas'),w=512,h=104
  cn.width=w;cn.height=h*16
  const c=cn.getContext('2d')
  c.fillStyle='#000';c.fillRect(0,0,w,cn.height)
  c.fillStyle='#fff';c.textAlign='center';c.textBaseline='middle'
  c.font='bold 88px "Arial Narrow",Arial,"Liberation Sans",sans-serif'
  registrations.forEach((text,i)=>c.fillText(text,w/2,h*(i+.55),w-44))
  texture=new CanvasTexture(cn)
  texture.name='Number plates'
  texture.anisotropy=4
  return texture
}
