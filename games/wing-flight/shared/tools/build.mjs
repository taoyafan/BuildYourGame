import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';
import { build } from 'esbuild';

const shared = new URL('../', import.meta.url);
const edition = process.argv.find(a => a.startsWith('--edition='))?.slice('--edition='.length);
if (!['classic', 'lite'].includes(edition)) throw new Error('Expected --edition=classic or --edition=lite');
const root = new URL('../' + edition + '/', shared);
const readShared = path => readFile(new URL(path, shared), 'utf8');
const readText = (path) => readFile(new URL(path, root), 'utf8');
const version = (await readText('VERSION')).trim();

const platformArg = process.argv.find((a) => a.startsWith('--platform='));
const platform = platformArg ? platformArg.slice('--platform='.length) : 'xiaohongshu';
const ADAPTERS = {
  web: null,
  xiaohongshu: 'platforms/xiaohongshu/adapter.js',
  bilibili: 'platforms/bilibili/adapter.js',
};
if (!Object.hasOwn(ADAPTERS, platform)) {
  throw new Error('Unknown platform: ' + platform + ' (expected one of ' + Object.keys(ADAPTERS).join(', ') + ')');
}
const adapterPath = ADAPTERS[platform];

const dev = process.argv.includes('--dev');
if (dev && (edition !== 'classic' || platform !== 'xiaohongshu')) throw new Error('Unsupported dev target');
const outputDir = dev ? 'dist/dev' : platform === 'xiaohongshu' ? 'dist/pkg' : `dist/${platform}`;
const pkgDir = new URL(outputDir + '/', root);
await mkdir(pkgDir, { recursive: true });

const bundle = await build({
  metafile: true,
  write: false,
  absWorkingDir: fileURLToPath(root),
  entryPoints: ['src/main.js'],
  outfile: fileURLToPath(new URL('app.js', pkgDir)),
  bundle: true,
  // 离线包与单文件预览共用内嵌音轨，首次交互时交给 Web Audio 解码。
  loader: { '.mp3': 'base64', '.png': 'dataurl' },
  format: 'iife',
  target: ['es2017'],
  minify: true,
  legalComments: 'inline',
  banner: { js: '/*! mp4-muxer\n' + await readShared('../node_modules/mp4-muxer/LICENSE') + '*/' },
  plugins: adapterPath ? [{
    name: 'platform-adapter',
    setup(b) {
      b.onResolve({ filter: /^\.\/platform\.js$/ }, () => ({
        path: fileURLToPath(new URL(adapterPath, shared)),
      }));
    },
  }] : [],
  define: {
    __WING_FLIGHT_VERSION__: JSON.stringify(version),
    __WING_FLIGHT_DEV__: JSON.stringify(dev),
  },
});

// 在输出前检查实际打入包内的依赖。共享模块只能依赖共享代码或 npm 包。
const seriesDir = fileURLToPath(new URL('../', shared));
const area = path => relative(seriesDir, resolve(fileURLToPath(root), path)).split(/[\\/]/)[0];
for (const [file, input] of Object.entries(bundle.metafile.inputs)) {
  for (const dep of input.imports) {
    if (dep.external) continue;
    const target = area(dep.path);
    if (target === 'node_modules' || target === 'shared') continue;
    if (target !== edition || area(file) === 'shared') {
      throw new Error('Invalid game dependency: ' + file + ' -> ' + dep.path);
    }
  }
}
await writeFile(new URL('app.js', pkgDir), bundle.outputFiles[0].contents);

const { title, slug } = JSON.parse(await readText('game.json'));
const home = await readText('home.html');
const vote = await readText('vote.html');
const styles = await readShared('src/ui.css') + '\n' + await readText('src/ui.css');
let indexHtml = (await readShared('index.html'))
  .replace('<head>', `<head>\n  <meta name="build-mode" content="${dev ? 'dev' : 'release'}">`)
  .replace('<!-- home -->', () => home.trimEnd())
  .replace('        <!-- vote -->', () => vote.trimEnd())
  .replaceAll('__TITLE__', title)
  .replace('__WING_FLIGHT_VERSION__', version);
// 源页面默认展示小红书/Web 控件。Toy 包只打入本平台可以使用的入口。
const isToy = platform === 'bilibili';
indexHtml = indexHtml
  .replace(/<!-- non-toy -->([\s\S]*?)<!-- \/non-toy -->/g, isToy ? '' : '$1')
  .replace(/<!-- toy-only\s+([\s\S]*?)-->/g, isToy ? '$1' : '');
const fileList = ['index.html', 'ui.css', 'app.js'];
if (platform === 'xiaohongshu') {
  // 录屏合成与回放使用离屏画布，随小工具包声明高消耗场景。
  await writeFile(new URL('mini_tool.json', pkgDir), JSON.stringify({ is_high_consumption_scene: true }));
  fileList.push('mini_tool.json');
} else if (platform === 'bilibili') {
  // 官方 Toy JS SDK，加载后提供 window.toy 端能力。
  indexHtml = indexHtml.replace(
    '<script src="./app.js" defer></script>',
    () => '<script src="//s1.hdslb.com/bfs/seed/toy/app/sdk/toy-sdk.js"></script>\n  <script src="./app.js" defer></script>'
  );
}

await Promise.all([
  writeFile(new URL('index.html', pkgDir), indexHtml),
  writeFile(new URL('ui.css', pkgDir), styles),
]);

const crcTable = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  crcTable[i] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function makeZip(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const compressed = deflateRawSync(data, { level: 9 });
    const useDeflate = compressed.length < data.length;
    const payload = useDeflate ? compressed : data;
    const method = useDeflate ? 8 : 0;
    const crc = crc32(data);

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(payload.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    nameBuf.copy(local, 30);
    localParts.push(local, payload);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(payload.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);
    centralParts.push(central);

    offset += local.length + payload.length;
  }
  const centralSize = centralParts.reduce((s, b) => s + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);
  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

const zipEntries = await Promise.all(
  fileList.map(async (name) => ({ name, data: await readFile(new URL(name, pkgDir)) }))
);
const zipBuf = makeZip(zipEntries);
const limit = 2 * 1024 * 1024;
if (zipBuf.length > limit) {
  throw new Error('Offline budget exceeded: ' + zipBuf.length + ' bytes > ' + limit);
}
const zipName = dev ? `dist/${slug}-xhs-dev.zip` : platform === 'xiaohongshu' ? `dist/${slug}-xhs.zip` : `dist/${slug}-${platform}.zip`;
await writeFile(new URL(zipName, root), zipBuf);

console.log(
  'Wing Flight ' + edition + ' ' + version + ' [' + platform + '] · ' +
  outputDir +
  ' + ' + zipName + ' (' + (zipBuf.length / 1024).toFixed(1) + ' KiB)'
);

const app = bundle.outputFiles[0].text;
const preview = indexHtml
  .replace('<link rel="stylesheet" href="./ui.css">', () => '<style>' + styles + '</style>')
  .replace('<script src="./app.js" defer></script>', '')
  .replace('</body>', () => '<script>' + app.replace(/<\/script/gi, '<\\/script') + '</script></body>');
const previewName = dev ? `dist/${slug}-dev-preview.html` : platform === 'xiaohongshu'
  ? `dist/${slug}-preview.html`
  : `dist/${slug}-${platform}-preview.html`;
await writeFile(new URL(previewName, root), preview);
console.log('Standalone H5: ' + (Buffer.byteLength(preview) / 1024).toFixed(1) + ' KiB');
