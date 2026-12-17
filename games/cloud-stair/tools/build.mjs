import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');
const version = (await read('VERSION')).trim();
const { outputFiles: [js] } = await build({
  absWorkingDir: fileURLToPath(root),
  entryPoints: ['src/main.js'],
  bundle: true,
  format: 'iife',
  target: ['es2020'],
  minify: true,
  legalComments: 'inline',
  write: false,
  define: { __CLOUD_STAIR_VERSION__: JSON.stringify(version) },
});
const css = await read('src/ui.css');
const html = (await read('index.html'))
  .replace('<!-- INLINE_STYLE -->', () => '<style>' + css + '</style>')
  .replace('<!-- INLINE_GAME -->', () => '<script>' + js.text.replace(/<\/script/gi, '<\\/script') + '</script>');
await mkdir(new URL('dist/', root), { recursive: true });
await writeFile(new URL('dist/index.html', root), html);
console.log('Cloud Stair ' + version + ' · ' + Buffer.byteLength(html).toLocaleString() + ' bytes · dist/index.html');
