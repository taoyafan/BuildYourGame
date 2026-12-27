import {readFileSync, mkdirSync, copyFileSync, writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {buildSync} from 'esbuild'

process.chdir(fileURLToPath(new URL('.', import.meta.url)))
const version = readFileSync('VERSION', 'utf8').trim()
if (version !== JSON.parse(readFileSync('package.json','utf8')).version) throw Error('版本不一致')
const html = readFileSync('src/index.html', 'utf8').replace('{{version}}', version)
const base64 = name => readFileSync('assets/'+name,'base64')
const tracks = ['sand','shoal'].map(id => base64(id+'.mp3'))
const code = ['sound','routes','ocean','studio','publish'].map(id => readFileSync('src/'+id+'.js','utf8')).join('\n;\n')
const result=buildSync({
  stdin:{contents:code,resolveDir:process.cwd()},bundle:true,write:false,format:'iife',
  target:['chrome61','es2017'],minify:true,
  banner:{js:'/*! mp4-muxer\n'+readFileSync('node_modules/mp4-muxer/LICENSE','utf8')+'*/\nconst tracks='+JSON.stringify(tracks)+';'}
})
mkdirSync('dist/pkg',{recursive:true})
copyFileSync('assets/reef.png','dist/pkg/reef.png')
for(const dir of ['dist','dist/pkg']) {
  // Local file:// images taint an export canvas. Inline the backdrop only for local use.
  const url=dir==='dist'?'data:image/png;base64,'+base64('reef.png'):'./reef.png'
  writeFileSync(dir+'/index.html',html.replace('{{reef}}',url))
  writeFileSync(dir+'/ocean.js',result.outputFiles[0].contents)
}
console.log('鱼群来信',version,'dist/index.html · dist/pkg')
