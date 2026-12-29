import {readFileSync, mkdirSync, writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import sharp from 'sharp'
import zopfli from '@gfx/zopfli'
import {runInNewContext} from 'node:vm'
import {buildSync} from 'esbuild'
import {glyphBanner} from './glyphs.mjs'

process.chdir(fileURLToPath(new URL('.', import.meta.url)))
const version = readFileSync('VERSION', 'utf8').trim()
if (version !== JSON.parse(readFileSync('package.json','utf8')).version) throw Error('版本不一致')
const mode=process.argv[2] || 'dev'
if(!['dev','release'].includes(mode)) throw Error('使用 dev 或 release')
const production=mode==='release'
const folder=production?'dist/release/pkg':'dist/pkg'
const html = readFileSync('src/index.html', 'utf8').replace('{{version}}', version).replace('{{mode}}',mode)
const base64 = name => readFileSync('assets/'+name,'base64')
const tracks = ['water','shoal'].map(id => base64(id+'.mp3'))
const code = ['sound','routes','ocean','lettering','studio','customize','audio-export','publish'].map(id => readFileSync('src/'+id+'.js','utf8')).join('\n;\n')
// Isolate the single-file Emscripten module from the page, without a blob worker.
const aac=readFileSync('node_modules/@mediabunny/aac-encoder/dist/modules/build/aac.js','utf8')
  .replace('import.meta.url',"''")
  .replace('!!globalThis.window','false').replace('!!globalThis.WorkerGlobalScope','false')
// Compress the original inline WASM bytes before JS escaping inflates the bundle.
const binary=aac.match(/function findWasmBinary\(\) \{ return binaryDecode\(.*\); \}/)
const decoder=aac.match(/function binaryDecode\(bin\)[\s\S]*?return o; \}/)
if(!binary || !decoder) throw Error('Unexpected AAC module layout')
const bytes=runInNewContext(decoder[0]+';'+binary[0]+';findWasmBinary()')
if(!WebAssembly.validate(bytes)) throw Error('Invalid AAC module')
const payload=Buffer.from(await zopfli.deflateAsync(Buffer.from(bytes),{numiterations:14,blocksplittingmax:0})).toString('base64')
const packed=aac.replace(binary[0],"function findWasmBinary(){return inflateSync(Uint8Array.from(atob('"+payload+"'),c=>c.charCodeAt(0)))}")
const result=buildSync({
  stdin:{contents:"import {inflateSync} from 'fflate';"+code+'\n;const createAac=(()=>{const exports={};'+packed+'\nreturn exports.default})()',resolveDir:process.cwd()},bundle:true,write:false,format:'iife',
  define:{IS_RELEASE:JSON.stringify(production)},
  target:['chrome61','es2017'],minify:true,charset:"utf8",
  banner:{js:glyphBanner()+'/*! '+['LICENSE.md','THIRD_PARTY_LICENSES.md'].map(name=>readFileSync('node_modules/h264-mp4-encoder/'+name,'utf8').replaceAll('*/','* /')).join('\n')+' */\n/*! AAC encoder via @mediabunny/aac-encoder 1.40.0, FFmpeg libavcodec (LGPL-2.1+). Sources and build instructions: https://www.npmjs.com/package/@mediabunny/aac-encoder/v/1.40.0 */\n/*! mp4-muxer\n'+readFileSync('node_modules/mp4-muxer/LICENSE','utf8')+'*/\nconst tracks='+JSON.stringify(tracks)+';'}
})
mkdirSync(folder,{recursive:true})
for(const name of ['reef','glass']) await sharp('assets/'+name+'.png').webp({quality:94}).toFile(folder+'/'+name+'.webp')
for(const dir of production?[folder]:['dist',folder]) {
  // Local file:// images taint an export canvas. Inline the backdrop only for local use.
  const url=name=>dir==='dist'?'data:image/webp;base64,'+readFileSync(folder+'/'+name+'.webp','base64'):'./'+name+'.webp'
  writeFileSync(dir+'/index.html',html.replace('{{reef}}',url('reef')).replace('{{glass}}',url('glass')))
  writeFileSync(dir+'/ocean.js',result.outputFiles[0].contents)
}
console.log('鱼群来信',version,mode,folder)
