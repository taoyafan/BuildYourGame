import {readFileSync, mkdirSync, copyFileSync, writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

process.chdir(fileURLToPath(new URL('.', import.meta.url)))
const version = readFileSync('VERSION', 'utf8').trim()
const html = readFileSync('src/index.html', 'utf8')
  .replace('{{version}}', version)
  .replace('<script src="ocean.js"></script>', () => '<script>' + readFileSync('src/ocean.js','utf8') + '</script>')
  .replaceAll('../assets/reef.png', 'reef.png')
mkdirSync('dist', {recursive:true})
copyFileSync('assets/reef.png', 'dist/reef.png')
writeFileSync('dist/index.html', html)
console.log('鱼群来信',version,'dist/index.html')
