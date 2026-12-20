import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const platformDir = path.dirname(fileURLToPath(import.meta.url));
const gameRoot = path.resolve(platformDir, '..', '..');
const version = fs.readFileSync(path.join(gameRoot, 'VERSION'), 'utf8').trim();
const devTools = process.argv.includes('--dev');
// Never ship the experimental cloud integration in any formal build.
const cloudSaveLab = devTools && process.argv.includes('--cloud-save-lab');
const uiPreview = devTools && process.argv.includes('--ui-preview');
const tapConfig = JSON.parse(fs.readFileSync(path.join(platformDir, 'config.json'), 'utf8'));
const pkgDir = path.join(gameRoot, 'dist', 'taptap', 'pkg');

fs.rmSync(pkgDir, { recursive: true, force: true });
fs.mkdirSync(path.join(pkgDir, 'assets', 'share'), { recursive: true });
fs.copyFileSync(path.join(gameRoot, 'assets/items.png'), path.join(pkgDir, 'assets/items.png'));
for (const file of ['wolf.jpg', 'camp.jpg']) {
  fs.copyFileSync(path.join(gameRoot, 'assets', 'share', file), path.join(pkgDir, 'assets', 'share', file));
}

const adapterPath = path.join(platformDir, 'adapter.js');
const bundle = await esbuild.build({
  write: false,
  entryPoints: [path.join(gameRoot, 'src', 'main.js')],
  bundle: true,
  format: 'iife',
  target: ['es2017', 'chrome61'],
  minify: true,
  sourcemap: false,
  legalComments: 'none',
  plugins: [{
    name: 'taptap-platform-adapter',
    setup(build) {
      build.onResolve({ filter: /^\.\/platform\.js$/ }, () => ({ path: adapterPath }));
    },
  }],
  define: {
    'globalThis.__EMBER_TAPTAP__': 'true',
    'globalThis.__EMBER_TAPTAP_CONFIG__': JSON.stringify(tapConfig),
    'globalThis.__EMBER_DEV__': devTools ? 'true' : 'false',
    'globalThis.__EMBER_CLOUD_SAVE_LAB__': cloudSaveLab ? 'true' : 'false',
    'globalThis.__EMBER_BUILD_VERSION__': JSON.stringify(version),
    'globalThis.__EMBER_UI_PREVIEW__': uiPreview ? 'true' : 'false',
  },
  outfile: path.join(pkgDir, 'app.js'),
});

if (bundle.outputFiles.length !== 1 || !bundle.outputFiles[0].path.endsWith('.js')) {
  throw new Error('Expected a single TapTap H5 script');
}
const payload = bundle.outputFiles[0].contents;
const fingerprint = createHash('sha256').update(payload).digest('hex').slice(0, 12);
const script = `app-${fingerprint}.js`;
fs.writeFileSync(path.join(pkgDir, script), payload);

const srcHtml = fs.readFileSync(path.join(gameRoot, 'index.html'), 'utf8');
const builtHtml = srcHtml
  .replace('<script type="module" src="./src/main.js"></script>', `<script defer src="./${script}"></script>`)
  .replace('<span id="settings-version"></span>', `<span id="settings-version">${version}</span>`);
if (builtHtml.includes('./src/main.js') || !builtHtml.includes(version)) {
  throw new Error('Failed to replace module script tag or version slot in index.html');
}
fs.writeFileSync(path.join(pkgDir, 'index.html'), builtHtml, 'utf8');

const stat = fs.statSync(path.join(pkgDir, script));
console.log(
  `taptap_BUILD_OK version=${version} devTools=${devTools} ${script}=${(stat.size / 1024).toFixed(1)} KiB pkgDir=${pkgDir}`
);
