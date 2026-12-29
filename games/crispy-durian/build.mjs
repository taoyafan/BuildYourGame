import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('.', import.meta.url)))

const version = readFileSync('VERSION', 'utf8').trim()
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

const jsFiles = ['sound.js', 'durian.js', 'publish.js', 'app.js']
const jsBody = jsFiles
  .map((name) => '/* --- ' + name + ' --- */\n' + readFileSync('src/' + name, 'utf8'))
  .join('\n;\n')

const bundledJs = '(function () {\n"use strict";\nvar IS_RELEASE = ' + JSON.stringify(isRelease) + ';\nvar APP_VERSION = ' + JSON.stringify(version) + ';\n' + jsBody + '\n})();\n'

const dirs = isRelease ? [targetDir] : ['dist', targetDir]
for (const dir of dirs) {
  mkdirSync(dir, { recursive: true })
  writeFileSync(dir + '/index.html', html, 'utf8')
  writeFileSync(dir + '/style.css', css, 'utf8')
  // 直接双击本地预览也能导出画布。平台包使用独立资源，避免大段内嵌数据。
  const art = {}
  for (const key of ['fruit', 'surprises', 'table']) {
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
