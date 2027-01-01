import { readFileSync, rmSync, mkdirSync, writeFileSync } from 'node:fs'
import { deflateRawSync } from 'node:zlib'
import { runInNewContext } from 'node:vm'
import { buildSync } from 'esbuild'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('.', import.meta.url)))

const version = readFileSync('VERSION', 'utf8').trim()
if (version !== JSON.parse(readFileSync('package.json', 'utf8')).version) throw Error('版本不一致')
const mode = process.argv[2] || 'dev'
if (mode !== 'dev' && mode !== 'release') {
  throw new Error('用法: node build.mjs [dev|release]')
}

const isRelease = mode === 'release'
const targetDir = isRelease ? 'dist/release/pkg' : 'dist/pkg'

const html = readFileSync('src/index.html', 'utf8')
  .replace(/\{\{version\}\}/g, version)
  .replace(/\{\{mode\}\}/g, mode)

const css = readFileSync('src/style.css', 'utf8')

const jsFiles = ['sound.js', 'body.js', 'clay.js', 'squish.js', 'durian.js', 'publish.js', 'hand.js', 'video.js', 'app.js']
const jsBody = jsFiles
  .map((name) => '/* --- ' + name + ' --- */\n' + readFileSync('src/' + name, 'utf8'))
  .join('\n;\n')

const bundledJs = '(function () {\n"use strict";\nvar IS_RELEASE = ' + JSON.stringify(isRelease) + ';\nvar APP_VERSION = ' + JSON.stringify(version) + ';\n' + jsBody.replace('KNEAD_BANK',readFileSync('src/art/knead.mulaw').toString('base64')).replace('PRESS_PCM',readFileSync('src/art/press.pcm').toString('base64')) + '\n})();\n'

const code = readFileSync('src/encoder.js', 'utf8') + '\n;window.encodeDurianMovie = encodeMovie;'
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
const payload=deflateRawSync(bytes,{level:9}).toString('base64')
const packed=aac.replace(binary[0],"function findWasmBinary(){return inflateSync(Uint8Array.from(atob('"+payload+"'),c=>c.charCodeAt(0)))}")
const result=buildSync({
  stdin:{contents:"import {inflateSync} from 'fflate';"+code+'\n;const createAac=(()=>{const exports={};'+packed+'\nreturn exports.default})()',resolveDir:process.cwd()},bundle:true,write:false,format:'iife',

  target:['chrome61','es2017'],minify:true,charset:"utf8",
  banner:{js:'/*! '+['LICENSE.md','THIRD_PARTY_LICENSES.md'].map(name=>readFileSync('node_modules/h264-mp4-encoder/'+name,'utf8').replaceAll('*/','* /')).join('\n')+' */\n/*! AAC encoder via @mediabunny/aac-encoder 1.40.0, FFmpeg libavcodec (LGPL-2.1+). Sources and build instructions: https://www.npmjs.com/package/@mediabunny/aac-encoder/v/1.40.0 */\n/*! mp4-muxer\n'+readFileSync('node_modules/mp4-muxer/LICENSE','utf8')+'*/'}
})

const dirs = isRelease ? [targetDir] : ['dist', targetDir]
for (const dir of dirs) {
  mkdirSync(dir, { recursive: true })
  rmSync(dir + '/cover.jpg', { force: true })
  writeFileSync(dir + '/encoder.js', result.outputFiles[0].contents)
  writeFileSync(dir + '/index.html', html, 'utf8')
  writeFileSync(dir + '/style.css', css, 'utf8')
  // 直接双击本地预览也能导出画布。平台包使用独立资源，避免大段内嵌数据。
  const art = {}
  for (const key of ['fruit', 'surprises', 'table', 'press', 'markets', 'medals']) {
    const name = key + '.webp'
    if (dir === 'dist') {
      art[key] = 'data:image/webp;base64,' + readFileSync('src/art/' + name).toString('base64')
    } else {
      writeFileSync(dir + '/' + name, readFileSync('src/art/' + name))
      art[key] = './' + name
    }
  }
  writeFileSync(dir + '/app.js', bundledJs.replace('ART_URLS', JSON.stringify(art)), 'utf8')
}

console.log('脆皮榴莲', version, mode, targetDir, 'js=' + bundledJs.length + 'B')
