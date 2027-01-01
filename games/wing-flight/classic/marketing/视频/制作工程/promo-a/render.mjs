import { build } from 'esbuild';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const gameDir = path.resolve(__dirname, '../../../..');
const workDir = path.join(gameDir, 'workspace', '视频渲染', 'promo-a');
const outMp4 = path.join(workDir, '我要飞着下班-方案A-无声母版-1080p60.mp4');
const deliverDir = path.join(gameDir, 'marketing', '视频', '正式成片');
const music = path.join(__dirname, '本机', '六点起飞.wav');
const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg';
const silent = process.argv.includes('--silent');
const bundlePath = path.join(workDir, 'render-bundle.js');

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log([
    '用法: node render.mjs [--chrome <路径>] [--silent]',
    '',
    '说明:',
    '  基于真实 flight-physics / scene3d / canvas-ui 以固定 60fps 离屏渲染',
    '  1080×1920 H.264 High Profile (14Mbps) 方案 A 实机宣传片。',
    '',
    '  默认使用本机/六点起飞.wav 和 FFmpeg 混入配乐，可设置 FFMPEG_PATH。',
    '  --silent 只输出无声母版及关键帧。',
    '',
    '输出位置（不入 Git）:',
    deliverDir,
    `  ${outMp4}`,
    `  ${path.join(workDir, 'key_*.png')}`,
  ].join('\n'));
  process.exit(0);
}

function findChrome() {
  const idx = process.argv.indexOf('--chrome');
  if (idx >= 0 && process.argv[idx + 1]) return process.argv[idx + 1];
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('未找到 Chrome 或 Edge，请通过 --chrome 指定可执行文件路径');
}

function soundtrack(frames) {
  if (silent) return;
  // 截断版留在右拉救场时，停在红环判定之前。用同一母版，避免两个版本动作不一致。
  if (frames !== 1038) throw new Error('画面长度发生变化，请重新确认 17.3 秒配乐和截断点');
  fs.mkdirSync(deliverDir, { recursive: true });
  for (const [cut, seconds] of [['完整', 17.3], ['悬念', 16]]) {
    const out = path.join(deliverDir, '我要飞着下班-方案A-' + cut + '版-1080p60.mp4');
    const result = spawnSync(ffmpeg, [
      '-v', 'error', '-y', '-i', outMp4, '-i', music,
      '-map', '0:v:0', '-map', '1:a:0', '-t', String(seconds), '-c:v', 'copy',
      '-af', 'afade=t=out:st=' + (seconds - 0.08) + ':d=0.08',
      '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', out,
    ], { stdio: 'inherit', windowsHide: true });
    if (result.status !== 0) throw result.error || new Error('配乐合成失败：' + cut);
    console.log('[render] ' + out);
  }
}

if (!silent) {
  if (!fs.existsSync(music)) throw new Error('请提供 ' + music + ' 或使用 --silent');
  if (spawnSync(ffmpeg, ['-version'], { windowsHide: true }).status !== 0) {
    throw new Error('找不到 FFmpeg，请设置 FFMPEG_PATH');
  }
}
fs.mkdirSync(workDir, { recursive: true });
await build({
  entryPoints: [path.join(__dirname, 'render-entry.js')],
  bundle: true, format: 'iife', outfile: bundlePath, loader: { '.png': 'dataurl' },
});

const chromePath = findChrome();
const userDataDir = fs.mkdtempSync(path.join(workDir, '_chrome_profile-'));

let chromeProc = null;
let finished = false;

function cleanup() {
  if (chromeProc) {
    try { chromeProc.kill(); } catch {}
    chromeProc = null;
  }
  try { fs.rmSync(bundlePath, { force: true }); } catch {}
  try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
}

const server = http.createServer((req, res) => {
  if (req.method === 'GET') {
    const reqPath = (req.url || '/').split('?')[0];
    const target = reqPath === '/' || reqPath === '/render.html'
      ? path.join(__dirname, 'render.html')
      : reqPath === '/render-bundle.js'
        ? bundlePath
        : null;
    if (!target || !fs.existsSync(target)) {
      res.writeHead(404);
      res.end('not found');
      return;
    }
    const mime = target.endsWith('.html')
      ? 'text/html; charset=utf-8'
      : 'application/javascript; charset=utf-8';
    res.writeHead(200, { 'Content-Type': mime });
    fs.createReadStream(target).pipe(res);
    return;
  }

  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const body = Buffer.concat(chunks);
    if (req.url === '/log') {
      console.log('[chrome]', body.toString('utf8'));
      res.writeHead(200);
      res.end('ok');
    } else if (req.url === '/upload-mp4') {
      fs.writeFileSync(outMp4, body);
      console.log('[render] wrote MP4:', outMp4, `(${(body.length / 1048576).toFixed(2)} MiB)`);
      res.writeHead(200);
      res.end('ok');
    } else if (req.url === '/upload-keys') {
      const keys = JSON.parse(body.toString('utf8'));
      for (const [name, dataUrl] of Object.entries(keys)) {
        if (!/^act[1-4]_[a-z]+$/.test(name)) continue;
        const b64 = String(dataUrl).replace(/^data:image\/png;base64,/, '');
        fs.writeFileSync(path.join(workDir, `key_${name}.png`), Buffer.from(b64, 'base64'));
      }
      res.writeHead(200);
      res.end('ok');
    } else if (req.url === '/done') {
      const { frames, bytes } = JSON.parse(body.toString('utf8'));
      console.log('[render] DONE:', frames, 'frames', bytes, 'bytes');
      res.writeHead(200);
      res.end('ok');
      finished = true;
      setTimeout(() => {
        cleanup();
        server.close(() => {
          soundtrack(frames);
          process.exit(0);
        });
      }, 300);
    } else if (req.url === '/error') {
      console.error('[chrome ERROR]', body.toString('utf8'));
      res.writeHead(500);
      res.end('err');
      cleanup();
      server.close(() => process.exit(1));
    } else {
      res.writeHead(404);
      res.end();
    }
  });
});

server.listen(0, '127.0.0.1', () => {
  const { port } = server.address();
  const url = `http://127.0.0.1:${port}/render.html`;
  chromeProc = spawn(chromePath, [
    '--headless=new',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--window-size=540,960',
    '--force-device-scale-factor=2',
    `--user-data-dir=${userDataDir}`,
    url,
  ], { stdio: 'ignore', windowsHide: true });

  setTimeout(() => {
    if (!finished) {
      console.error('[render] timeout after 420s');
      cleanup();
      server.close(() => process.exit(2));
    }
  }, 420000);
});
