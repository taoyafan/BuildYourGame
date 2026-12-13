import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const platformDir = path.dirname(fileURLToPath(import.meta.url));
const gameRoot = path.resolve(platformDir, '..', '..');
const version = fs.readFileSync(path.join(gameRoot, 'VERSION'), 'utf8').trim();
const devTools = process.argv.includes('--dev');
const uiPreview = devTools && process.argv.includes('--ui-preview');
const target = process.argv.includes('--taptap') ? 'taptap' : 'xiaohongshu';
const tapConfig = target === 'taptap'
  ? JSON.parse(fs.readFileSync(path.join(gameRoot, 'platforms/taptap/config.json'), 'utf8'))
  : null;
const outRoot = path.join(gameRoot, 'dist', target);
const pkgDir = path.join(outRoot, 'pkg');

fs.rmSync(pkgDir, { recursive: true, force: true });
fs.mkdirSync(path.join(pkgDir,'assets'), { recursive: true });
fs.copyFileSync(path.join(gameRoot,'assets/items.png'),path.join(pkgDir,'assets/items.png'));
if (target === 'xiaohongshu') {
  const shareDir = path.join(pkgDir, 'assets', 'share');
  fs.mkdirSync(shareDir);
  for (const file of ['wolf.jpg', 'camp.jpg']) {
    fs.copyFileSync(path.join(gameRoot, 'assets', 'share', file), path.join(shareDir, file));
  }
}

// 1. 将 Three.js + 共享源码打成符合小红书容器规范的经典 IIFE ES2017/Chrome61 单脚本
await esbuild.build({
  entryPoints: [path.join(gameRoot, 'src', 'main.js')],
  bundle: true,
  format: 'iife',
  target: ['es2017', 'chrome61'],
  minify: true,
  sourcemap: false,
  legalComments: 'none',
  define: {
    'globalThis.__EMBER_TAPTAP__': target === 'taptap' ? 'true' : 'false',
    'globalThis.__EMBER_TAPTAP_CONFIG__': JSON.stringify(tapConfig),
    'globalThis.__EMBER_DEV__': devTools ? 'true' : 'false',
    'globalThis.__EMBER_UI_PREVIEW__': uiPreview ? 'true' : 'false',
  },
  outfile: path.join(pkgDir, 'app.js'),
});

// 2. 生成离线入口 index.html（经典脚本外链，无 type="module"）
const srcHtml = fs.readFileSync(path.join(gameRoot, 'index.html'), 'utf8');
const builtHtml = srcHtml
  .replace(
    '<script type="module" src="./src/main.js"></script>',
    '<script defer src="./app.js"></script>'
  )
  .replace('<span id="settings-version"></span>', `<span id="settings-version">${version}</span>`);
if (builtHtml.includes('./src/main.js') || !builtHtml.includes(version)) {
  throw new Error('Failed to replace module script tag or version slot in index.html');
}
fs.writeFileSync(path.join(pkgDir, 'index.html'), builtHtml, 'utf8');

const stat = fs.statSync(path.join(pkgDir, 'app.js'));
console.log(
  `${target}_BUILD_OK version=${version} devTools=${devTools} app.js=${(stat.size / 1024).toFixed(1)} KiB pkgDir=${pkgDir}`
);
