// Photographs one coconut palm for the island's planting cards.
// node tools/istana/kad.mjs <leaf atlas png> <out png>
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {chromium} from 'playwright'
import {build} from 'vite'
import {kelapa} from './kelapa.mjs'
const {tree}=kelapa(31,8.4,{lean:.9}),h=Buffer.alloc(8);h.writeUInt32LE(tree.n,0);h.writeUInt32LE(tree.i.length,4)
const bin=Buffer.concat([h,Buffer.from(new Float32Array(tree.v).buffer),Buffer.from(new Uint32Array(tree.i).buffer)])
const out=await build({logLevel:'error',configFile:false,build:{write:false,minify:false,lib:{entry:join(import.meta.dirname,'../hutan/shoot.js'),formats:['iife'],name:'kad'}}})
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']}),tab=await browser.newPage()
await tab.addScriptTag({content:[out].flat()[0].output[0].code})
const b64=f=>readFileSync(f).toString('base64')
const r=await tab.evaluate(a=>window.shoot(a),{bin:bin.toString('base64'),png:b64(process.argv[2]),bark:b64(new URL('../../public/surface/bark.png',import.meta.url)),crown:[[9,11.4]]})
writeFileSync(process.argv[3],Buffer.from(r.cards[1],'base64'))
await browser.close()
