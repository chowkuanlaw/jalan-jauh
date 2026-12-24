// Photographs the five tree meshes for the distant forest.
//   node tools/hutan/impostor.mjs <atlas.png> <output directory>
// Writes kad.png (4 views x 5 species, matches `crown` in scatter.js) and
// siluet.png (one square view each for the far shore of the lake).
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {chromium} from 'playwright'
import {build} from 'vite'
import {crown} from '../../src/scatter.js'

const [atlas,dir]=process.argv.slice(2)
const out=await build({logLevel:'error',configFile:false,build:{write:false,minify:false,lib:{entry:join(import.meta.dirname,'shoot.js'),formats:['iife'],name:'kad'}}})
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']})
const tab=await browser.newPage()
tab.on('console',m=>console.log(m.text()));tab.on('pageerror',e=>console.log(e))
await tab.addScriptTag({content:[out].flat()[0].output[0].code})
const b64=f=>readFileSync(f).toString('base64'),root=new URL('../../public/',import.meta.url)
const r=await tab.evaluate(a=>window.shoot(a),{bin:b64(new URL('models/pass.bin',root)),png:b64(atlas),bark:b64(new URL('surface/bark.png',root)),crown})
r.cards.forEach((s,i)=>writeFileSync(join(dir,`kad-${i}.png`),Buffer.from(s,'base64')))
r.flat.forEach((s,i)=>writeFileSync(join(dir,`siluet-${i}.png`),Buffer.from(s,'base64')))
await browser.close()
