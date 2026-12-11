import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const platformDir = path.dirname(fileURLToPath(import.meta.url));
const gameRoot = path.resolve(platformDir, '..', '..');
const version = fs.readFileSync(path.join(gameRoot, 'VERSION'), 'utf8').trim();
const devTools = process.argv.includes('--dev');
const outDir = path.join(gameRoot, 'dist', 'wechat');

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

// 1. 拷贝微信小游戏轻量适配器
fs.copyFileSync(path.join(platformDir, 'adapter.js'), path.join(outDir, 'adapter.js'));

// 2. 打包主逻辑 bundle（IIFE，剔除或保留 Dev 开关）
await esbuild.build({
  entryPoints: [path.join(gameRoot, 'src', 'main.js')],
  bundle: true,
  format: 'iife',
  target: ['es2017'],
  minify: true,
  sourcemap: false,
  legalComments: 'none',
  define: {
    'globalThis.__EMBER_DEV__': devTools ? 'true' : 'false',
  },
  outfile: path.join(outDir, 'bundle.js'),
});

// 3. 微信小游戏入口 game.js
fs.writeFileSync(
  path.join(outDir, 'game.js'),
  `require('./adapter.js');\nrequire('./bundle.js');\n`,
  'utf8'
);

// 4. 微信小游戏配置 game.json（竖屏）
fs.writeFileSync(
  path.join(outDir, 'game.json'),
  JSON.stringify({
    deviceOrientation: 'portrait',
    showStatusBar: false,
    networkTimeout: { request: 10000, downloadFile: 10000 },
  }, null, 2) + '\n',
  'utf8'
);

// 5. 微信开发者工具工程配置 project.config.json（AppID 可在微信开发者工具中替换为真实 AppID）
fs.writeFileSync(
  path.join(outDir, 'project.config.json'),
  JSON.stringify({
    description: `微光守望 v${version}`,
    setting: {
      urlCheck: false,
      es6: false,
      enhance: false,
      minified: true,
      checkSiteMap: false,
    },
    compileType: 'game',
    appid: 'touristappid',
    projectname: 'ember-watch',
  }, null, 2) + '\n',
  'utf8'
);

const stat = fs.statSync(path.join(outDir, 'bundle.js'));
console.log(
  `WECHAT_BUILD_OK version=${version} devTools=${devTools} bundle.js=${(stat.size / 1024).toFixed(1)} KiB outDir=${outDir}`
);
