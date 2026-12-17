import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';
import { build } from 'esbuild';

const root = new URL('../', import.meta.url);
const readText = (path) => readFile(new URL(path, root), 'utf8');
const version = (await readText('VERSION')).trim();

const pkgDir = new URL('dist/pkg/', root);
const assetsDir = new URL('dist/pkg/assets/', root);
await mkdir(assetsDir, { recursive: true });

await build({
  absWorkingDir: fileURLToPath(root),
  entryPoints: ['src/main.js'],
  outfile: fileURLToPath(new URL('app.js', pkgDir)),
  bundle: true,
  format: 'iife',
  target: ['es2017'],
  minify: true,
  legalComments: 'inline',
  define: {
    __CLOUD_STAIR_VERSION__: JSON.stringify(version),
  },
});

await Promise.all([
  copyFile(new URL('index.html', root), new URL('index.html', pkgDir)),
  copyFile(new URL('src/ui.css', root), new URL('ui.css', pkgDir)),
  copyFile(new URL('art/shanmen-kit.glb', root), new URL('shanmen-kit.glb', assetsDir)),
  copyFile(new URL('art/sea-of-clouds.jpg', root), new URL('sea-of-clouds.jpg', assetsDir)),
  copyFile(new URL('art/dawn-clouds.jpg', root), new URL('dawn-clouds.jpg', assetsDir)),
  copyFile(new URL('art/wanderer.glb', root), new URL('wanderer.glb', assetsDir)),
  copyFile(new URL('art/cliff-albedo.jpg', root), new URL('cliff-albedo.jpg', assetsDir)),
  copyFile(new URL('art/jade-albedo.jpg', root), new URL('jade-albedo.jpg', assetsDir)),
]);

// Build standard forward-slash ZIP for Xiaohongshu minitool upload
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

const fileList = [
  'index.html',
  'ui.css',
  'app.js',
  'assets/shanmen-kit.glb',
  'assets/sea-of-clouds.jpg',
  'assets/dawn-clouds.jpg',
  'assets/wanderer.glb',
  'assets/cliff-albedo.jpg',
  'assets/jade-albedo.jpg',
];
const zipEntries = await Promise.all(
  fileList.map(async (name) => ({ name, data: await readFile(new URL(name, pkgDir)) }))
);
const zipBuf = makeZip(zipEntries);
const limit=2*1024*1024;
if(zipBuf.length>limit)throw new Error('Offline budget exceeded: '+zipBuf.length+' bytes > '+limit);
const zipPath = new URL('dist/cloud-stair-xhs.zip', root);
await writeFile(zipPath, zipBuf);

console.log(
  'Cloud Stair ' + version + ' · dist/pkg + dist/cloud-stair-xhs.zip (' +
  (zipBuf.length / 1024).toFixed(1) + ' KiB)'
);

// A separate, self-contained H5 preview for reviewers. The upload ZIP keeps separate assets.
const standaloneData=Object.fromEntries(await Promise.all(
  Object.entries({shanmen:'art/shanmen-kit.glb',wanderer:'art/wanderer.glb',
    panorama:'art/sea-of-clouds.jpg',sunset:'art/dawn-clouds.jpg',terrain:'art/cliff-albedo.jpg',jade:'art/jade-albedo.jpg'}).map(async ([key,path])=>
      [key,(await readFile(new URL(path,root))).toString('base64')])
));
const [doc,css,app]=await Promise.all([readText('index.html'),readText('src/ui.css'),readText('dist/pkg/app.js')]);
const preview=doc
  .replace('<link rel="stylesheet" href="./ui.css">',()=>'<style>'+css+'</style>')
  .replace('<script src="./app.js" defer></script>',()=>'<script>globalThis.__CLOUD_STAIR_INLINE__='+JSON.stringify(standaloneData)+';\n'+app.replace(/<\/script/gi,'<\\/script')+'</script>');
await writeFile(new URL('dist/cloud-stair-preview.html',root),preview);
console.log('Standalone H5: '+Buffer.byteLength(preview)+' bytes');
