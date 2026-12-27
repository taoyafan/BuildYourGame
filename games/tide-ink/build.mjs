import {readFileSync, mkdirSync, copyFileSync, writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

process.chdir(fileURLToPath(new URL('.', import.meta.url)))
const version = readFileSync('VERSION', 'utf8').trim()
const html = readFileSync('src/index.html', 'utf8')
  .replace('{{version}}', version)
  .replaceAll('../assets/reef.png', 'reef.png')
mkdirSync('dist', {recursive:true})
copyFileSync('assets/reef.png', 'dist/reef.png')
// Bundle local audio for offline decoding, including file:// previews.
const tracks = ['sand','shoal'].map(id => readFileSync('assets/'+id+'.mp3','base64'))
const bundled = 'const tracks = ' + JSON.stringify(tracks) + '\n' +
  ['sound.js','ocean.js'].map(file => readFileSync('src/'+file,'utf8')).join('\n')
writeFileSync('dist/ocean.js', bundled)
writeFileSync('dist/index.html', html)
console.log('鱼群来信',version,'dist/index.html')
